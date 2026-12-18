import { HomeIcon } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { CreateListingButton } from "@/components/host/create-listing-button";
import { ListingCard } from "@/components/host/listing-card";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/session";
import { getHostOverview } from "@/lib/listings/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("hostListings") };
}

/** Danh sách chỗ ở của host (H2) */
export default async function HostListingsPage() {
  const t = await getTranslations("HostListings");

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-10 sm:px-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
        <CreateListingButton />
      </div>
      <Suspense fallback={<ListingGridSkeleton />}>
        <ListingGrid />
      </Suspense>
    </div>
  );
}

async function ListingGrid() {
  await requireUser("/host/listings");
  const [overview, t] = await Promise.all([getHostOverview(), getTranslations("HostListings")]);

  if (overview.listings.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-16 text-center">
        <HomeIcon className="size-10 text-muted-foreground" aria-hidden="true" />
        <h2 className="text-lg font-semibold">{t("emptyTitle")}</h2>
        <p className="max-w-md text-muted-foreground">{t("empty")}</p>
      </div>
    );
  }

  return (
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {overview.listings.map((listing) => (
        <ListingCard key={listing.id} listing={listing} />
      ))}
    </div>
  );
}

function ListingGridSkeleton() {
  return (
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
      {Array.from({ length: 3 }, (_, index) => (
        <Skeleton key={index} className="aspect-4/5 rounded-2xl" />
      ))}
    </div>
  );
}
