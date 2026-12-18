import type { HostOverview } from "@beeana/shared";
import { ArrowRightIcon, HomeIcon, IdCardIcon, MailWarningIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { CreateListingButton } from "@/components/host/create-listing-button";
import { ListingCard } from "@/components/host/listing-card";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { requireUser } from "@/lib/auth/session";
import { getHostOverview } from "@/lib/listings/server";

/** Trang "Hôm nay" của chủ nhà: việc cần làm và các chỗ ở. Đặt phòng sẽ được thêm ở GĐ 3. */
export default async function HostTodayPage() {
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
        <TodayContent todayLabel={t("today")} />
      </Suspense>
    </div>
  );
}

async function TodayContent({ todayLabel }: { todayLabel: string }) {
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
