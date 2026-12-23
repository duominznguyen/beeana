import type { ReservationDetail } from "@beeana/shared";
import {
  ArrowLeftIcon,
  BadgeCheckIcon,
  CalendarCheckIcon,
  CalendarXIcon,
  CircleAlertIcon,
  HourglassIcon,
  MessageCircleIcon,
} from "lucide-react";
import type { Metadata } from "next";
import { notFound, unstable_rethrow } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense, type ReactNode } from "react";
import { BookingStatusBadge } from "@/components/booking/booking-status-badge";
import { PriceBreakdown, PriceRow } from "@/components/booking/price-breakdown";
import { ReservationActions } from "@/components/host/reservation-actions";
import { BookingReviewSection } from "@/components/reviews/booking-review-section";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { UserAvatar } from "@/components/user-avatar";
import { Link } from "@/i18n/navigation";
import { ApiError } from "@/lib/api/client";
import { serverApiFetch } from "@/lib/api/server";
import { requireUser } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("hostReservation") };
}

type ReservationPageProps = PageProps<"/[locale]/host/reservations/[id]">;

/** Chi tiết một đặt phòng phía chủ nhà: khách, lời nhắn, tiền nhận, trả lời yêu cầu hoặc hủy */
export default async function ReservationPage({ params }: ReservationPageProps) {
  const t = await getTranslations("HostReservations");

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
      <Link
        href="/host/reservations"
        className="flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" aria-hidden="true" />
        {t("backToList")}
      </Link>
      <Suspense fallback={<ReservationSkeleton />}>
        <Reservation params={params} />
      </Suspense>
    </div>
  );
}

async function Reservation({ params }: Pick<ReservationPageProps, "params">) {
  const { id } = await params;
  await requireUser(`/host/reservations/${id}`);
  let reservation: ReservationDetail;
  try {
    reservation = await serverApiFetch<ReservationDetail>(`/host/reservations/${encodeURIComponent(id)}`);
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof ApiError && (error.status === 400 || error.status === 404)) {
      notFound();
    }
    throw error;
  }

  const [t, tListing, tPage, format] = await Promise.all([
    getTranslations("HostReservations"),
    getTranslations("Listing"),
    getTranslations("ListingPage"),
    getFormatter(),
  ]);
  const { guest, listing, price } = reservation;
  const amount = (value: number) => format.number(value, { style: "currency", currency: price.currency });
  const instant = (iso: string) =>
    format.dateTime(new Date(iso), {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  // Từ chối, hết hạn hay khách rút yêu cầu: chưa thu đồng nào
  const noMoney =
    reservation.status === "DECLINED" ||
    reservation.status === "EXPIRED" ||
    (reservation.status === "CANCELLED_BY_GUEST" && reservation.confirmedAt === null);
  const feePercent = format.number(reservation.hostFeeBps / 10_000, {
    style: "percent",
    maximumFractionDigits: 2,
  });

  return (
    <article className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {t("detailTitle", { name: guest.firstName })}
        </h1>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <BookingStatusBadge status={reservation.status} />
          <span>
            {t("code")} <span className="font-mono text-foreground">{reservation.code}</span>
          </span>
          <span>{listing.title}</span>
        </p>
      </header>

      <HostNotice reservation={reservation} />
      <ReservationActions
        id={reservation.id}
        canRespond={reservation.canRespond}
        canCancel={reservation.canCancel}
        guestName={guest.firstName}
        total={amount(price.total)}
      />

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-16">
        <div className="flex flex-col gap-8">
          {reservation.review.status !== "NOT_YET" && (
            <>
              <BookingReviewSection
                audience="host"
                bookingId={reservation.id}
                state={reservation.review}
                counterpartName={guest.firstName}
              />
              <Separator />
            </>
          )}
          <Section title={t("guestTitle")}>
            <Link
              href={`/users/${guest.id}`}
              className="flex w-fit items-center gap-4 rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <UserAvatar user={guest} className="size-14 text-lg" />
              <span className="flex flex-col gap-1">
                <span className="font-semibold">{guest.firstName}</span>
                <span className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  {guest.identityVerified && (
                    <Badge variant="secondary">
                      <BadgeCheckIcon data-icon="inline-start" />
                      {tPage("identityVerified")}
                    </Badge>
                  )}
                  {t("guestSince", {
                    date: format.dateTime(new Date(guest.joinedAt), { month: "long", year: "numeric" }),
                  })}
                  {" · "}
                  {t("completedTrips", { count: guest.completedTrips })}
                </span>
              </span>
            </Link>
            {guest.bio && <p className="whitespace-pre-line text-sm text-muted-foreground">{guest.bio}</p>}
            {reservation.conversationId && (
              <Link
                href={`/host/inbox/${reservation.conversationId}`}
                className={buttonVariants({ variant: "outline", className: "w-fit" })}
              >
                <MessageCircleIcon data-icon="inline-start" aria-hidden="true" />
                {t("messageGuest")}
              </Link>
            )}
            <div className="flex flex-col gap-1">
              <h3 className="text-sm font-medium">{t("guestMessage")}</h3>
              {reservation.guestMessage ? (
                <p className="whitespace-pre-line rounded-xl border p-4 text-sm">
                  {reservation.guestMessage}
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">{t("noMessage")}</p>
              )}
            </div>
          </Section>

          <Separator />
          <Section title={t("details")}>
            <dl className="grid gap-4 sm:grid-cols-3">
              <Detail label={t("checkIn")}>{instant(reservation.checkInAt)}</Detail>
              <Detail label={t("checkOut")}>{instant(reservation.checkOutAt)}</Detail>
              <Detail label={t("guests")}>{t("guestCount", { count: reservation.guestCount })}</Detail>
              <Detail label={t("listing")}>
                <Link href={`/rooms/${listing.id}`} className="underline underline-offset-4">
                  {listing.title}
                </Link>
              </Detail>
              <Detail label={t("bookingType")}>
                {reservation.instantBook ? t("instantBook") : t("requestToBook")}
              </Detail>
              <Detail label={t("cancellation")}>
                {tListing(`cancellation.${reservation.cancellationPolicy}`)}
              </Detail>
            </dl>
          </Section>
        </div>

        <aside>
          <div className="flex flex-col gap-5 rounded-2xl border p-6 lg:sticky lg:top-24">
            <h2 className="text-lg font-semibold">{t("priceTitle")}</h2>
            <PriceBreakdown
              currency={price.currency}
              nightlyRates={price.nightlyRates}
              discount={price.discount}
              total={price.total}
            >
              {!noMoney && (
                <>
                  <Separator className="my-2" />
                  {price.refundAmount > 0 && (
                    <PriceRow label={t("refundedToGuest")} value={`−${amount(price.refundAmount)}`} />
                  )}
                  {reservation.hostFeeAmount > 0 && (
                    <PriceRow
                      label={t("hostFee", { percent: feePercent })}
                      value={`−${amount(reservation.hostFeeAmount)}`}
                    />
                  )}
                  <PriceRow
                    className="text-base font-semibold"
                    label={reservation.status === "PENDING_HOST_APPROVAL" ? t("payoutExpected") : t("payout")}
                    value={amount(reservation.hostPayout)}
                  />
                </>
              )}
            </PriceBreakdown>
            {noMoney && <p className="text-sm text-muted-foreground">{t("noMoney")}</p>}
          </div>
        </aside>
      </div>
    </article>
  );
}

/** Tình trạng của đặt phòng và việc chủ nhà cần làm */
async function HostNotice({ reservation }: { reservation: ReservationDetail }) {
  const [t, format] = await Promise.all([getTranslations("HostReservations.notice"), getFormatter()]);
  const when = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" });
  const amount = (value: number) =>
    format.number(value, { style: "currency", currency: reservation.price.currency });
  const reason = reservation.cancellationReason && (
    <p>{t("reason", { reason: reservation.cancellationReason })}</p>
  );

  switch (reservation.status) {
    case "PENDING_HOST_APPROVAL":
      return (
        <Notice icon={<HourglassIcon />} title={t("pendingTitle")}>
          <p>{t("pending", { deadline: reservation.expiresAt ? when(reservation.expiresAt) : "—" })}</p>
        </Notice>
      );
    case "CONFIRMED":
      return (
        <Notice icon={<CalendarCheckIcon />} title={t("confirmedTitle")}>
          <p>{t("confirmed")}</p>
        </Notice>
      );
    case "COMPLETED":
      return (
        <Notice icon={<CalendarCheckIcon />} title={t("completedTitle")}>
          <p>{t("completed", { payout: amount(reservation.hostPayout) })}</p>
        </Notice>
      );
    case "DECLINED":
      return (
        <Notice icon={<CalendarXIcon />} title={t("declinedTitle")}>
          {reason}
          <p>{t("released")}</p>
        </Notice>
      );
    case "EXPIRED":
      return (
        <Notice icon={<CalendarXIcon />} title={t("expiredTitle")}>
          <p>{t("expired")}</p>
        </Notice>
      );
    case "CANCELLED_BY_GUEST":
      return reservation.confirmedAt ? (
        <Notice icon={<CalendarXIcon />} title={t("cancelledByGuestTitle")}>
          {reason}
          <p>
            {t("cancelledByGuest", {
              refund: amount(reservation.price.refundAmount),
              payout: amount(reservation.hostPayout),
            })}
          </p>
        </Notice>
      ) : (
        <Notice icon={<CalendarXIcon />} title={t("withdrawnTitle")}>
          {reason}
          <p>{t("released")}</p>
        </Notice>
      );
    case "CANCELLED_BY_HOST":
      return (
        <Notice icon={<CircleAlertIcon />} title={t("cancelledByHostTitle")}>
          {reason}
          <p>{t("cancelledByHost", { refund: amount(reservation.price.refundAmount) })}</p>
        </Notice>
      );
    default:
      return null;
  }
}

function Notice({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <Alert role="status">
      {icon}
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="flex flex-col gap-1">{children}</AlertDescription>
    </Alert>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-sm font-medium">{label}</dt>
      <dd className="text-sm text-muted-foreground">{children}</dd>
    </div>
  );
}

function ReservationSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-hidden="true">
      <Skeleton className="h-9 w-2/3" />
      <Skeleton className="h-16 w-full" />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-16">
        <div className="flex flex-col gap-4">
          <Skeleton className="h-14 w-64" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    </div>
  );
}
