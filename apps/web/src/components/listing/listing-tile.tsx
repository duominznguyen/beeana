"use client";

import type { ListingCard } from "@beeana/shared";
import { AwardIcon, ChevronLeftIcon, ChevronRightIcon, ImageIcon, StarIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { usePriceFormat } from "@/lib/format/use-price";
import { cn } from "@/lib/utils";

interface ListingTileProps {
  listing: ListingCard;
  /** Link tới trang chi tiết, có thể kèm ngày và số khách đang tìm */
  href: string;
  /** Đang được trỏ tới trên bản đồ */
  highlighted?: boolean;
  onHover?: (id: string | null) => void;
  /** Nút đặt trên góc ảnh (thả tim) */
  action?: ReactNode;
  /** Ảnh đầu tiên tải ngay (thẻ đầu trang) */
  priority?: boolean;
}

/** Một chỗ ở trong kết quả tìm kiếm hoặc danh sách yêu thích */
export function ListingTile({ listing, href, highlighted = false, onHover, action, priority = false }: ListingTileProps) {
  const t = useTranslations("ListingTile");
  const tListing = useTranslations("Listing");
  const format = useFormatter();
  const { price } = usePriceFormat();
  const [photo, setPhoto] = useState(0);
  const photos = listing.photoUrls;
  const place = listing.ward ?? listing.province;
  const heading = t("heading", { type: tListing(`propertyType.${listing.propertyType}`), place });

  return (
    <article
      className="group/tile flex flex-col gap-3"
      onMouseEnter={() => onHover?.(listing.id)}
      onMouseLeave={() => onHover?.(null)}
    >
      <div
        className={cn(
          "relative aspect-square overflow-hidden rounded-xl bg-muted ring-offset-2 transition-shadow",
          highlighted && "ring-2 ring-foreground",
        )}
      >
        <Link href={href} tabIndex={-1} aria-hidden="true" className="block size-full">
          {photos.length > 0 ? (
            // eslint-disable-next-line @next/next/no-img-element -- ảnh từ kho file
            <img
              src={photos[photo]}
              alt=""
              loading={priority ? "eager" : "lazy"}
              fetchPriority={priority ? "high" : undefined}
              decoding="async"
              className="size-full object-cover"
            />
          ) : (
            <span className="flex size-full items-center justify-center text-muted-foreground">
              <ImageIcon className="size-10" />
            </span>
          )}
        </Link>
        {listing.hostIsSuperhost && (
          <span className="pointer-events-none absolute top-3 left-3 flex items-center gap-1 rounded-full bg-background/95 px-2.5 py-1 text-xs font-semibold shadow-sm">
            <AwardIcon className="size-3.5" aria-hidden="true" />
            {t("superhost")}
          </span>
        )}
        {action && <div className="absolute top-2 right-2">{action}</div>}
        {photos.length > 1 && (
          <>
            <PhotoButton
              side="left"
              label={t("previousPhoto")}
              hidden={photo === 0}
              onClick={() => setPhoto((current) => current - 1)}
            />
            <PhotoButton
              side="right"
              label={t("nextPhoto")}
              hidden={photo === photos.length - 1}
              onClick={() => setPhoto((current) => current + 1)}
            />
            <div className="pointer-events-none absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1" aria-hidden="true">
              {photos.map((url, index) => (
                <span
                  key={url}
                  className={cn("size-1.5 rounded-full bg-white/60", index === photo && "bg-white")}
                />
              ))}
            </div>
          </>
        )}
      </div>
      <Link href={href} className="flex flex-col gap-0.5 rounded-md text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        <div className="flex items-start justify-between gap-2">
          <h2 className="line-clamp-1 font-semibold">{heading}</h2>
          <span className="flex shrink-0 items-center gap-1">
            {listing.ratingAvg !== null && listing.reviewCount > 0 ? (
              <>
                <StarIcon className="size-3.5 fill-current" aria-hidden="true" />
                <span className="sr-only">{t("rating")}</span>
                {format.number(listing.ratingAvg, { minimumFractionDigits: 1, maximumFractionDigits: 2 })}
                <span className="text-muted-foreground">({listing.reviewCount})</span>
              </>
            ) : (
              t("new")
            )}
          </span>
        </div>
        <p className="line-clamp-1 text-muted-foreground">{listing.title}</p>
        <p className="text-muted-foreground">
          {t("rooms", { bedrooms: listing.bedrooms, beds: listing.beds })}
        </p>
        <p className="mt-1">
          {listing.stay ? (
            <>
              {listing.stay.discount && (
                <s className="mr-1.5 text-muted-foreground">
                  <span className="sr-only">{t("originalPrice")}</span>
                  {price(listing.stay.subtotal, listing.currency)}
                </s>
              )}
              {t.rich("stayTotal", {
                total: price(listing.stay.total, listing.currency),
                nights: listing.stay.nights,
                strong: (chunks) => <strong className="font-semibold">{chunks}</strong>,
              })}
            </>
          ) : (
            t.rich("perNight", {
              price: price(listing.basePrice, listing.currency),
              strong: (chunks) => <strong className="font-semibold">{chunks}</strong>,
            })
          )}
        </p>
      </Link>
    </article>
  );
}

function PhotoButton({
  side,
  label,
  hidden,
  onClick,
}: {
  side: "left" | "right";
  label: string;
  hidden: boolean;
  onClick: () => void;
}) {
  if (hidden) {
    return null;
  }
  const Icon = side === "left" ? ChevronLeftIcon : ChevronRightIcon;
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cn(
        "absolute top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full bg-background/90 opacity-0 shadow-sm transition-opacity outline-none group-hover/tile:opacity-100 hover:bg-background focus-visible:opacity-100 pointer-coarse:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/50",
        side === "left" ? "left-2" : "right-2",
      )}
    >
      <Icon className="size-4" aria-hidden="true" />
    </button>
  );
}
