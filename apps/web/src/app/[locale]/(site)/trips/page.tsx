import { TRIP_TABS, tripsQuerySchema, type Paginated, type TripListItem, type TripTab } from "@beeana/shared";
import { ImageIcon, LuggageIcon, StarIcon } from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BookingStatusBadge } from "@/components/booking/booking-status-badge";
import { StatusTabs } from "@/components/layout/status-tabs";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { serverApiFetch } from "@/lib/api/server";
import { requireUser } from "@/lib/auth/session";
import { dayToDate } from "@/lib/calendar/month";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("trips"), robots: { index: false } };
}

type SearchParams = PageProps<"/[locale]/trips">["searchParams"];

/** Chuyến đi của khách (G5): sắp tới (kể cả yêu cầu chờ chủ nhà), đã qua, đã hủy */
export default async function TripsPage({ searchParams }: { searchParams: SearchParams }) {
  const t = await getTranslations("Trips");

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
      <Suspense fallback={<TripsSkeleton />}>
        <TripList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function TripList({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const tab: TripTab = tripsQuerySchema.shape.tab.safeParse(first(params.tab)).data ?? "upcoming";
  const cursor = tripsQuerySchema.shape.cursor.safeParse(first(params.cursor) || undefined).data;
  await requireUser(tab === "upcoming" ? "/trips" : `/trips?tab=${tab}`);
  const query = new URLSearchParams({ tab, ...(cursor && { cursor }) });
  const [page, t, format] = await Promise.all([
    serverApiFetch<Paginated<TripListItem>>(`/trips?${query}`),
    getTranslations("Trips"),
    getFormatter(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <StatusTabs
        pathname="/trips"
        param="tab"
        current={tab}
        items={TRIP_TABS.map((value) => ({ value, label: t(`tabs.${value}`) }))}
        label={t("tabsLabel")}
      />
      {page.items.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed px-6 py-16 text-center">
          <LuggageIcon className="size-10 text-muted-foreground" aria-hidden="true" />
          <p className="text-muted-foreground">{t(`empty.${tab}`)}</p>
          {tab === "upcoming" && (
            <Link href="/search" className={buttonVariants()}>
              {t("startSearching")}
            </Link>
          )}
        </div>
      ) : (
        <ul className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {page.items.map((trip) => (
            <li key={trip.id}>
              <Link
                href={`/trips/${trip.id}`}
                className="group flex flex-col gap-3 rounded-2xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-2xl bg-muted text-muted-foreground">
                  {trip.listing.coverPhotoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- ảnh từ kho file
                    <img
                      src={trip.listing.coverPhotoUrl}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="size-full object-cover transition-transform group-hover:scale-[1.02]"
                    />
                  ) : (
                    <ImageIcon className="size-10" aria-hidden="true" />
                  )}
                  <BookingStatusBadge status={trip.status} className="absolute top-3 left-3 shadow-sm" />
                  {trip.reviewDue && (
                    <Badge className="absolute top-3 right-3 shadow-sm">
                      <StarIcon data-icon="inline-start" aria-hidden="true" />
                      {t("writeReview")}
                    </Badge>
                  )}
                </div>
                <div className="flex flex-col gap-0.5">
                  <p className="line-clamp-1 font-medium">{trip.listing.title}</p>
                  <p className="text-sm text-muted-foreground">
                    {format.dateTimeRange(dayToDate(trip.checkIn), dayToDate(trip.checkOut), {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      timeZone: "UTC",
                    })}
                    {" · "}
                    {[trip.listing.ward, trip.listing.province].filter(Boolean).join(", ")}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {t("hostedBy", { name: trip.host.firstName })}
                  </p>
                  {trip.status === "PENDING_HOST_APPROVAL" && trip.expiresAt && (
                    <p className="text-sm font-medium">
                      {t("respondBy", {
                        deadline: format.dateTime(new Date(trip.expiresAt), {
                          dateStyle: "medium",
                          timeStyle: "short",
                        }),
                      })}
                    </p>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="flex justify-end gap-2">
        {cursor && (
          <Link
            href={{ pathname: "/trips", query: { tab } }}
            className={buttonVariants({ variant: "ghost" })}
          >
            {t("firstPage")}
          </Link>
        )}
        {page.nextCursor && (
          <Link
            href={{ pathname: "/trips", query: { tab, cursor: page.nextCursor } }}
            className={buttonVariants({ variant: "outline" })}
          >
            {t("nextPage")}
          </Link>
        )}
      </div>
    </div>
  );
}

function TripsSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <Skeleton className="h-9 w-72" />
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((index) => (
          <div key={index} className="flex flex-col gap-3">
            <Skeleton className="aspect-[4/3] rounded-2xl" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        ))}
      </div>
    </div>
  );
}
