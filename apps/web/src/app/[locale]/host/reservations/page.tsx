import {
  HOST_RESERVATION_TABS,
  hostReservationsQuerySchema,
  type HostReservationTab,
  type Paginated,
  type ReservationListItem,
} from "@beeana/shared";
import { CalendarIcon } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ListingFilter } from "@/components/host/listing-filter";
import { ReservationRow } from "@/components/host/reservation-row";
import { StatusTabs } from "@/components/layout/status-tabs";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { serverApiFetch } from "@/lib/api/server";
import { requireUser } from "@/lib/auth/session";
import { getHostOverview } from "@/lib/listings/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("hostReservations") };
}

type SearchParams = PageProps<"/[locale]/host/reservations">["searchParams"];

/** Đặt phòng của chủ nhà (H4): yêu cầu chờ trả lời, sắp tới, đang ở, đã qua, đã hủy */
export default async function HostReservationsPage({ searchParams }: { searchParams: SearchParams }) {
  const t = await getTranslations("HostReservations");

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <ReservationList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ReservationList({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const { shape } = hostReservationsQuerySchema;
  const tab: HostReservationTab = shape.tab.safeParse(first(params.tab)).data ?? "pending";
  const listingId = shape.listingId.safeParse(first(params.listingId) || undefined).data;
  const cursor = shape.cursor.safeParse(first(params.cursor) || undefined).data;
  const baseQuery = { tab, ...(listingId && { listingId }) };
  await requireUser(`/host/reservations?${new URLSearchParams(baseQuery)}`);
  const [page, overview, t] = await Promise.all([
    serverApiFetch<Paginated<ReservationListItem>>(
      `/host/reservations?${new URLSearchParams({ ...baseQuery, ...(cursor && { cursor }) })}`,
    ),
    getHostOverview(),
    getTranslations("HostReservations"),
  ]);
  const listings = overview.listings.flatMap((listing) =>
    listing.title ? [{ id: listing.id, title: listing.title }] : [],
  );

  return (
    <div className="flex flex-col gap-6">
      <StatusTabs
        pathname="/host/reservations"
        param="tab"
        current={tab}
        items={HOST_RESERVATION_TABS.map((value) => ({ value, label: t(`tabs.${value}`) }))}
        query={listingId ? { listingId } : {}}
        label={t("tabsLabel")}
      />
      {listings.length > 1 && (
        <ListingFilter
          pathname="/host/reservations"
          listings={listings}
          current={listingId ?? null}
          query={{ tab }}
          label={t("listingFilter")}
          allLabel={t("allListings")}
        />
      )}
      {page.items.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-16 text-center">
          <CalendarIcon className="size-10 text-muted-foreground" aria-hidden="true" />
          <p className="text-muted-foreground">{t(`empty.${tab}`)}</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {page.items.map((reservation) => (
            <li key={reservation.id}>
              <ReservationRow reservation={reservation} />
            </li>
          ))}
        </ul>
      )}
      <div className="flex justify-end gap-2">
        {cursor && (
          <Link
            href={{ pathname: "/host/reservations", query: baseQuery }}
            className={buttonVariants({ variant: "ghost" })}
          >
            {t("firstPage")}
          </Link>
        )}
        {page.nextCursor && (
          <Link
            href={{ pathname: "/host/reservations", query: { ...baseQuery, cursor: page.nextCursor } }}
            className={buttonVariants({ variant: "outline" })}
          >
            {t("nextPage")}
          </Link>
        )}
      </div>
    </div>
  );
}
