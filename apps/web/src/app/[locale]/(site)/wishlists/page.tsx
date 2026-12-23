import type { WishlistSummary } from "@beeana/shared";
import { HeartIcon } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { serverApiFetch } from "@/lib/api/server";
import { requireUser } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("wishlists"), robots: { index: false } };
}

export default async function WishlistsPage() {
  const t = await getTranslations("Wishlists");

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
      <Suspense fallback={<WishlistGridSkeleton />}>
        <WishlistGrid />
      </Suspense>
    </div>
  );
}

async function WishlistGrid() {
  await requireUser("/wishlists");
  const [lists, t] = await Promise.all([serverApiFetch<WishlistSummary[]>("/wishlists"), getTranslations("Wishlists")]);

  if (lists.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-16 text-center">
        <HeartIcon className="size-10 text-muted-foreground" aria-hidden="true" />
        <h2 className="text-lg font-semibold">{t("emptyTitle")}</h2>
        <p className="max-w-md text-sm text-muted-foreground">{t("emptyHint")}</p>
        <Link href="/search" className={buttonVariants({ variant: "outline" })}>
          {t("explore")}
        </Link>
      </div>
    );
  }

  return (
    <ul className="grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
      {lists.map((list) => (
        <li key={list.id}>
          <Link
            href={`/wishlists/${list.id}`}
            className="group flex flex-col gap-2 rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <span className="flex aspect-square items-center justify-center overflow-hidden rounded-xl bg-muted shadow-sm">
              {list.coverPhotoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- ảnh từ kho file
                <img
                  src={list.coverPhotoUrl}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="size-full object-cover transition-transform group-hover:scale-105"
                />
              ) : (
                <HeartIcon className="size-10 text-muted-foreground" aria-hidden="true" />
              )}
            </span>
            <span className="flex flex-col">
              <span className="truncate font-semibold">{list.name}</span>
              <span className="text-sm text-muted-foreground">
                {t("itemCount", { count: list.itemCount })}
                {list.shared && ` · ${t("sharedBadge")}`}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function WishlistGridSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-3 lg:grid-cols-4" aria-hidden="true">
      {Array.from({ length: 4 }, (_, index) => (
        <div key={index} className="flex flex-col gap-2">
          <Skeleton className="aspect-square rounded-xl" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      ))}
    </div>
  );
}
