import {
  INBOX_FILTERS,
  conversationsQuerySchema,
  type ConversationListItem,
  type InboxFilter,
  type Paginated,
} from "@beeana/shared";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ListingFilter } from "@/components/host/listing-filter";
import { StatusTabs } from "@/components/layout/status-tabs";
import { ConversationList } from "@/components/messages/conversation-list";
import { Skeleton } from "@/components/ui/skeleton";
import { serverApiFetch } from "@/lib/api/server";
import { requireUser } from "@/lib/auth/session";
import { getHostOverview } from "@/lib/listings/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("hostInbox"), robots: { index: false } };
}

type SearchParams = PageProps<"/[locale]/host/inbox">["searchParams"];

/** Hộp thư của chủ nhà (H5): lọc chưa đọc, theo giai đoạn đặt phòng và theo chỗ ở */
export default async function HostInboxPage({ searchParams }: { searchParams: SearchParams }) {
  const t = await getTranslations("HostInbox");

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <HostInbox searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function HostInbox({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const { shape } = conversationsQuerySchema;
  const filter: InboxFilter = shape.filter.safeParse(first(params.filter)).data ?? "all";
  const listingId = shape.listingId.safeParse(first(params.listingId) || undefined).data;
  const baseQuery = { filter, ...(listingId && { listingId }) };
  await requireUser(`/host/inbox?${new URLSearchParams(baseQuery)}`);
  const [page, overview, t] = await Promise.all([
    serverApiFetch<Paginated<ConversationListItem>>(
      `/conversations?${new URLSearchParams({ role: "host", ...baseQuery })}`,
    ),
    getHostOverview(),
    getTranslations("HostInbox"),
  ]);
  const listings = overview.listings.flatMap((listing) =>
    listing.title ? [{ id: listing.id, title: listing.title }] : [],
  );

  return (
    <div className="flex flex-col gap-6">
      <StatusTabs
        pathname="/host/inbox"
        param="filter"
        current={filter}
        items={INBOX_FILTERS.map((value) => ({ value, label: t(`filters.${value}`) }))}
        query={listingId ? { listingId } : {}}
        label={t("tabsLabel")}
      />
      {listings.length > 1 && (
        <ListingFilter
          pathname="/host/inbox"
          listings={listings}
          current={listingId ?? null}
          query={{ filter }}
          label={t("listingFilter")}
          allLabel={t("allListings")}
        />
      )}
      <ConversationList
        key={`${filter}:${listingId ?? ""}`}
        initial={page}
        role="host"
        filter={filter}
        listingId={listingId}
        emptyText={t(`empty.${filter}`)}
      />
    </div>
  );
}
