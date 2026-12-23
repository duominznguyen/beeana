import type { SharedWishlist } from "@beeana/shared";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { cache, Suspense } from "react";
import { ListingTile } from "@/components/listing/listing-tile";
import { Skeleton } from "@/components/ui/skeleton";
import { HeartButton } from "@/components/wishlists/heart-button";
import { ApiError } from "@/lib/api/client";
import { publicApiFetch } from "@/lib/api/server";

/** Xem qua link chia sẻ: công khai, không gửi cookie. Link đã thu hồi hoặc sai là trang 404. */
const getSharedWishlist = cache(async (token: string) => {
  try {
    return await publicApiFetch<SharedWishlist>(`/shared-wishlists/${encodeURIComponent(token)}`);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 400 || error.status === 404)) {
      notFound();
    }
    throw error;
  }
});

export async function generateMetadata({ params }: PageProps<"/[locale]/wishlists/shared/[token]">): Promise<Metadata> {
  const { token } = await params;
  const wishlist = await getSharedWishlist(token);
  // Link riêng tư: không cho công cụ tìm kiếm lập chỉ mục
  return { title: wishlist.name, robots: { index: false, follow: false } };
}

export default function SharedWishlistPage({ params }: PageProps<"/[locale]/wishlists/shared/[token]">) {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6">
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <Shared params={params} />
      </Suspense>
    </div>
  );
}

async function Shared({ params }: Pick<PageProps<"/[locale]/wishlists/shared/[token]">, "params">) {
  const { token } = await params;
  const [wishlist, t] = await Promise.all([getSharedWishlist(token), getTranslations("Wishlists")]);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <p className="text-sm text-muted-foreground">{t("sharedBy", { name: wishlist.ownerFirstName })}</p>
        <h1 className="text-3xl font-semibold tracking-tight break-words">{wishlist.name}</h1>
        <p className="text-muted-foreground">{t("itemCount", { count: wishlist.items.length })}</p>
      </div>
      {wishlist.items.length === 0 ? (
        <p className="rounded-2xl border border-dashed px-6 py-16 text-center text-muted-foreground">
          {t("sharedEmpty")}
        </p>
      ) : (
        <ul className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {wishlist.items.map((listing) => (
            <li key={listing.id}>
              <ListingTile
                listing={listing}
                href={`/rooms/${listing.id}`}
                action={<HeartButton listingId={listing.id} listingTitle={listing.title} />}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
