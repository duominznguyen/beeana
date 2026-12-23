import {
  HOST_TODAY_TABS,
  reviewPath,
  type HostOverview,
  type HostReservationTab,
  type HostToday,
  type HostTodayTab,
  type Paginated,
  type ReservationListItem,
  type SuperhostStatus,
} from "@beeana/shared";
import { ArrowRightIcon, BanknoteIcon, HomeIcon, IdCardIcon, MailWarningIcon } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { CreateListingButton } from "@/components/host/create-listing-button";
import { ListingCard } from "@/components/host/listing-card";
import { ReservationRow } from "@/components/host/reservation-row";
import { SuperhostCard } from "@/components/host/superhost-card";
import { StatusTabs } from "@/components/layout/status-tabs";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { UserAvatar } from "@/components/user-avatar";
import { Link } from "@/i18n/navigation";
import { serverApiFetch } from "@/lib/api/server";
import { requireUser } from "@/lib/auth/session";
import { formatStayRange } from "@/lib/format/stay-range";
import { getHostOverview } from "@/lib/listings/server";

type SearchParams = PageProps<"/[locale]/host">["searchParams"];

/**
 * Trang "Hôm nay" của chủ nhà (H6): việc cần làm (nhắc xác minh, tài khoản nhận tiền, yêu cầu chờ trả lời),
 * đặt phòng theo ngày (trả phòng, đang ở, sắp đến, sắp tới, cần đánh giá), tiến độ Chủ nhà siêu cấp, chỗ ở.
 */
export default async function HostTodayPage({ searchParams }: { searchParams: SearchParams }) {
  const t = await getTranslations("Host");

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-10 sm:px-6">
      <Suspense
        fallback={
          <div className="flex flex-col gap-2" aria-hidden="true">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-9 w-56" />
          </div>
        }
      >
        <TodayContent todayLabel={t("today")} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const PENDING_PREVIEW = 3;

async function TodayContent({
  todayLabel,
  searchParams,
}: {
  todayLabel: string;
  searchParams: SearchParams;
}) {
  const [user, overview, t] = await Promise.all([
    requireUser("/host"),
    getHostOverview(),
    getTranslations("Host"),
  ]);
  const needsAttention = overview.listings.filter((listing) =>
    ["DRAFT", "REJECTED", "APPROVED"].includes(listing.status),
  );

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <p className="text-sm font-medium text-muted-foreground">{todayLabel}</p>
          <h1 className="text-3xl font-semibold tracking-tight">{t("greeting", { name: user.firstName })}</h1>
        </div>
        <CreateListingButton variant="outline" />
      </div>

      <Reminders overview={overview} />

      <Suspense fallback={null}>
        <PendingRequests />
      </Suspense>

      {overview.listings.length > 0 && (
        <Suspense fallback={<Skeleton className="h-80 rounded-2xl" />}>
          <TodayBoard searchParams={searchParams} />
        </Suspense>
      )}

      {overview.listings.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-16 text-center">
          <HomeIcon className="size-10 text-muted-foreground" aria-hidden="true" />
          <h2 className="text-lg font-semibold">{t("emptyTitle")}</h2>
          <p className="max-w-md text-muted-foreground">{t("empty")}</p>
          <CreateListingButton className="mt-2" />
        </div>
      ) : (
        <section className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-xl font-semibold">
              {needsAttention.length > 0 ? t("needsAttention") : t("yourListings")}
            </h2>
            <Link href="/host/listings" className={buttonVariants({ variant: "link", className: "px-0" })}>
              {t("allListings", { count: overview.listings.length })}
              <ArrowRightIcon data-icon="inline-end" aria-hidden="true" />
            </Link>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {(needsAttention.length > 0 ? needsAttention : overview.listings).slice(0, 3).map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}

/** Yêu cầu đặt phòng chờ trả lời, hạn gần nhất trước. Không có thì ẩn cả mục. */
async function PendingRequests() {
  const [page, t] = await Promise.all([
    serverApiFetch<Paginated<ReservationListItem>>(`/host/reservations?tab=pending&limit=${PENDING_PREVIEW}`),
    getTranslations("Host"),
  ]);
  if (page.items.length === 0) {
    return null;
  }
  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-xl font-semibold">{t("pendingRequests")}</h2>
        <Link href="/host/reservations" className={buttonVariants({ variant: "link", className: "px-0" })}>
          {t("allReservations")}
          <ArrowRightIcon data-icon="inline-end" aria-hidden="true" />
        </Link>
      </div>
      <ul className="flex flex-col gap-3">
        {page.items.map((reservation) => (
          <li key={reservation.id}>
            <ReservationRow reservation={reservation} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** "Xem tất cả" của từng danh sách dẫn tới tab tương ứng ở trang Đặt phòng */
const ALL_RESERVATIONS_TAB: Record<HostTodayTab, HostReservationTab> = {
  checkingOut: "current",
  hosting: "current",
  arriving: "upcoming",
  upcoming: "upcoming",
  reviews: "past",
};

/** Đặt phòng theo ngày (các tab), nhắc tài khoản nhận tiền và tiến độ Chủ nhà siêu cấp */
async function TodayBoard({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const [today, superhost, t, format] = await Promise.all([
    serverApiFetch<HostToday>("/host/today"),
    serverApiFetch<SuperhostStatus>("/host/superhost"),
    getTranslations("HostToday"),
    getFormatter(),
  ]);
  const requested = HOST_TODAY_TABS.find((tab) => tab === params.tab);
  // Mặc định: danh sách đầu tiên có việc
  const tab = requested ?? HOST_TODAY_TABS.find((candidate) => today.counts[candidate] > 0) ?? "checkingOut";
  const { payouts } = today;
  const shown = tab === "reviews" ? today.reviews.length : today[tab].length;

  return (
    <>
      {payouts.methodMissing && (
        <Alert>
          <BanknoteIcon />
          <AlertTitle>{payouts.heldCount > 0 ? t("payoutHeldTitle") : t("payoutMethodTitle")}</AlertTitle>
          <AlertDescription>
            {payouts.heldCount > 0
              ? t("payoutHeld", {
                  count: payouts.heldCount,
                  amount: format.number(payouts.heldAmount, {
                    style: "currency",
                    currency: payouts.currency,
                  }),
                })
              : t("payoutMethod")}
          </AlertDescription>
          <AlertAction>
            <Link href="/host/earnings#payout-methods" className={buttonVariants({ size: "sm" })}>
              {t("payoutAction")}
            </Link>
          </AlertAction>
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <section className="flex min-w-0 flex-col gap-4">
          <h2 className="text-xl font-semibold">{t("title")}</h2>
          <StatusTabs
            pathname="/host"
            param="tab"
            current={tab}
            items={HOST_TODAY_TABS.map((value) => ({
              value,
              label: t("tabLabel", { label: t(`tabs.${value}`), count: today.counts[value] }),
            }))}
            label={t("tabsLabel")}
          />
          {shown === 0 ? (
            <p className="rounded-2xl border border-dashed px-6 py-10 text-center text-muted-foreground">
              {t(`empty.${tab}`)}
            </p>
          ) : tab === "reviews" ? (
            <ul className="flex flex-col gap-3">
              {today.reviews.map((review) => (
                <li
                  key={review.reservationId}
                  className="flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <UserAvatar user={review.guest} className="size-10" />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate font-medium">{review.guest.firstName}</span>
                      <span className="truncate text-sm text-muted-foreground">
                        {review.listing.title} · {formatStayRange(format, review.checkIn, review.checkOut)}
                      </span>
                    </span>
                  </span>
                  <span className="flex flex-wrap items-center gap-3">
                    <span className="text-sm text-muted-foreground">
                      {t("reviewDeadline", {
                        date: format.dateTime(new Date(review.deadline), { dateStyle: "medium" }),
                      })}
                    </span>
                    <Link
                      href={reviewPath("host", review.reservationId)}
                      className={buttonVariants({ size: "sm" })}
                    >
                      {t("writeReview")}
                    </Link>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="flex flex-col gap-3">
              {today[tab].map((reservation: ReservationListItem) => (
                <li key={reservation.id}>
                  <ReservationRow reservation={reservation} />
                </li>
              ))}
            </ul>
          )}
          {today.counts[tab] > shown && (
            <Link
              href={{ pathname: "/host/reservations", query: { tab: ALL_RESERVATIONS_TAB[tab] } }}
              className={buttonVariants({ variant: "link", className: "w-fit px-0" })}
            >
              {t("seeAll", { count: today.counts[tab] })}
              <ArrowRightIcon data-icon="inline-end" aria-hidden="true" />
            </Link>
          )}
        </section>

        <SuperhostCard status={superhost} />
      </div>
    </>
  );
}

async function Reminders({ overview }: { overview: HostOverview }) {
  const t = await getTranslations("Host");
  if (overview.emailVerified && overview.identityVerified) {
    return null;
  }
  return (
    <div className="flex flex-col gap-3">
      {!overview.emailVerified && (
        <Alert>
          <MailWarningIcon />
          <AlertTitle>{t("emailTitle")}</AlertTitle>
          <AlertDescription>{t("email")}</AlertDescription>
          <AlertAction>
            <Link href="/account" className={buttonVariants({ size: "sm", variant: "outline" })}>
              {t("emailAction")}
            </Link>
          </AlertAction>
        </Alert>
      )}
      {!overview.identityVerified && (
        <Alert>
          <IdCardIcon />
          <AlertTitle>{t("identityTitle")}</AlertTitle>
          <AlertDescription>{t("identity")}</AlertDescription>
          <AlertAction>
            <Link href="/account/identity-verification" className={buttonVariants({ size: "sm" })}>
              {t("identityAction")}
            </Link>
          </AlertAction>
        </Alert>
      )}
    </div>
  );
}
