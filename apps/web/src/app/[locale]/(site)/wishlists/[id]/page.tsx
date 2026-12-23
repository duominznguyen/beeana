import type { WishlistDetail } from "@beeana/shared";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { WishlistView } from "@/components/wishlists/wishlist-view";
import { ApiError } from "@/lib/api/client";
import { serverApiFetch } from "@/lib/api/server";
import { requireUser } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("wishlists"), robots: { index: false } };
}

export default function WishlistPage({ params }: PageProps<"/[locale]/wishlists/[id]">) {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6">
      <Suspense fallback={<WishlistSkeleton />}>
        <Wishlist params={params} />
      </Suspense>
    </div>
  );
}

async function Wishlist({ params }: Pick<PageProps<"/[locale]/wishlists/[id]">, "params">) {
  const { id } = await params;
  await requireUser(`/wishlists/${id}`);
  let wishlist: WishlistDetail;
  try {
    wishlist = await serverApiFetch<WishlistDetail>(`/wishlists/${encodeURIComponent(id)}`);
  } catch (error) {
    // Không phải của mình cũng là 404, như thể danh sách không tồn tại
    if (error instanceof ApiError && (error.status === 400 || error.status === 404)) {
      notFound();
    }
    throw error;
  }
  return <WishlistView wishlist={wishlist} />;
}

function WishlistSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-hidden="true">
      <Skeleton className="h-9 w-64" />
      <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="aspect-square rounded-xl" />
        ))}
      </div>
    </div>
  );
}
