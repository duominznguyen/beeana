import {
  LISTING_STATUSES,
  adminListingsQuerySchema,
  type AdminListingListItem,
  type ListingStatus,
  type Paginated,
} from "@beeana/shared";
import { ImageIcon } from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AdminSearch } from "@/components/admin/admin-search";
import { StatusTabs } from "@/components/layout/status-tabs";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { serverApiFetch } from "@/lib/api/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("adminListings") };
}

type SearchParams = PageProps<"/[locale]/admin/listings">["searchParams"];

/** Thứ tự tab: việc cần làm trước */
const TABS: ListingStatus[] = ["PENDING_REVIEW", "APPROVED", "PUBLISHED", "REJECTED", "SUSPENDED", "UNLISTED", "DRAFT"];

export default async function AdminListingsPage({ searchParams }: { searchParams: SearchParams }) {
  const t = await getTranslations("Admin.listings");

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <ListingsQueue searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ListingsQueue({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const status = adminListingsQuerySchema.shape.status.safeParse(first(params.status)).data ?? "PENDING_REVIEW";
  const q = adminListingsQuerySchema.shape.q.safeParse(first(params.q) || undefined).data;
  const cursor = adminListingsQuerySchema.shape.cursor.safeParse(first(params.cursor) || undefined).data;
  const query = new URLSearchParams({ status, ...(q && { q }), ...(cursor && { cursor }) });
  const [page, t, format] = await Promise.all([
    serverApiFetch<Paginated<AdminListingListItem>>(`/admin/listings?${query}`),
    getTranslations(),
    getFormatter(),
  ]);
  const baseQuery = { status, ...(q && { q }) };

  return (
    <div className="flex flex-col gap-4">
      <StatusTabs
        pathname="/admin/listings"
        current={status}
        items={TABS.filter((value) => LISTING_STATUSES.includes(value)).map((value) => ({
          value,
          label: t(`Listing.status.${value}`),
        }))}
        query={q ? { q } : {}}
        label={t("Admin.listings.filter")}
      />
      <AdminSearch
        pathname="/admin/listings"
        label={t("Admin.listings.search")}
        placeholder={t("Admin.listings.searchPlaceholder")}
        submit={t("Admin.listings.searchSubmit")}
      />
      {page.items.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-16 text-center text-muted-foreground">
          <p>{status === "PENDING_REVIEW" && !q ? t("Admin.listings.queueEmpty") : t("Admin.listings.empty")}</p>
        </div>
      ) : (
        <div className="rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("Admin.listings.listing")}</TableHead>
                <TableHead>{t("Admin.listings.host")}</TableHead>
                <TableHead>{status === "PENDING_REVIEW" ? t("Admin.listings.submitted") : t("Admin.listings.updated")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {page.items.map((listing) => (
                <TableRow key={listing.id}>
                  <TableCell>
                    <Link href={`/admin/listings/${listing.id}`} className="flex items-center gap-3 hover:underline">
                      <span className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
                        {listing.coverPhotoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element -- ảnh từ kho file
                          <img src={listing.coverPhotoUrl} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
                        ) : (
                          <ImageIcon className="size-5 text-muted-foreground" aria-hidden="true" />
                        )}
                      </span>
                      <span className="flex min-w-0 flex-col">
                        <span className="font-medium">{listing.title ?? t("HostListings.untitled")}</span>
                        <span className="text-muted-foreground">{listing.province ?? "—"}</span>
                      </span>
                    </Link>
                  </TableCell>
                  <TableCell>
                    <span className="flex flex-col">
                      <span>{t("Common.fullName", { firstName: listing.host.firstName, lastName: listing.host.lastName })}</span>
                      <span className="text-muted-foreground">
                        {listing.host.identityVerified ? t("Admin.listings.hostVerified") : t("Admin.listings.hostUnverified")}
                      </span>
                    </span>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {format.dateTime(new Date((status === "PENDING_REVIEW" && listing.submittedAt) || listing.updatedAt), {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <div className="flex justify-end gap-2">
        {cursor && (
          <Link href={{ pathname: "/admin/listings", query: baseQuery }} className={buttonVariants({ variant: "ghost" })}>
            {t("Admin.users.firstPage")}
          </Link>
        )}
        {page.nextCursor && (
          <Link
            href={{ pathname: "/admin/listings", query: { ...baseQuery, cursor: page.nextCursor } }}
            className={buttonVariants({ variant: "outline" })}
          >
            {t("Admin.users.nextPage")}
          </Link>
        )}
      </div>
    </div>
  );
}
