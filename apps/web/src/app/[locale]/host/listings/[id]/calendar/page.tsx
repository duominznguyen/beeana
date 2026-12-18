import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { HostCalendar } from "@/components/host/calendar/host-calendar";
import { ListingStatusBadge } from "@/components/host/listing-status-badge";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { requireUser } from "@/lib/auth/session";
import { getHostListing } from "@/lib/listings/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("hostCalendar") };
}

type Params = PageProps<"/[locale]/host/listings/[id]/calendar">["params"];

/** Lịch & giá theo ngày của một chỗ ở (H3) */
export default async function ListingCalendarPage({ params }: { params: Params }) {
  const t = await getTranslations("HostCalendar");

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-10 sm:px-6">
      <Link
        href="/host/listings"
        className="flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" aria-hidden="true" />
        {t("back")}
      </Link>
      <Suspense
        fallback={
          <div className="flex flex-col gap-6" aria-hidden="true">
            <Skeleton className="h-9 w-72" />
            <Skeleton className="aspect-7/4 rounded-xl" />
          </div>
        }
      >
        <CalendarContent params={params} />
      </Suspense>
    </div>
  );
}

async function CalendarContent({ params }: { params: Params }) {
  const { id } = await params;
  await requireUser(`/host/listings/${id}/calendar`);
  const [listing, t] = await Promise.all([getHostListing(id), getTranslations()]);

  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-3xl font-semibold tracking-tight">{t("HostCalendar.title")}</h1>
          <p className="flex items-center gap-2 text-muted-foreground">
            {listing.title ?? t("HostListings.untitled")}
            <ListingStatusBadge status={listing.status} />
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href={`/host/listings/${listing.id}/edit/pricing`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            {t("HostCalendar.editPricing")}
          </Link>
          <Link
            href={`/host/listings/${listing.id}/edit/booking`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            {t("HostCalendar.editStay")}
          </Link>
        </div>
      </div>
      <HostCalendar listingId={listing.id} currency={listing.currency} />
    </>
  );
}
