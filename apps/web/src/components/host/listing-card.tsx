import { LISTING_STEPS, type HostListingSummary } from "@beeana/shared";
import { CalendarDaysIcon, ImageIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { ListingActions } from "./listing-actions";
import { ListingStatusBadge } from "./listing-status-badge";

/** Bước nên mở khi host bấm "Tiếp tục": bước kế tiếp sau bước cuối đã xong */
function resumeStep(listing: HostListingSummary) {
  return LISTING_STEPS[Math.min(listing.lastCompletedStep, LISTING_STEPS.length - 1)];
}

/** Một chỗ ở trong danh sách của host */
export async function ListingCard({ listing }: { listing: HostListingSummary }) {
  const t = await getTranslations();
  const draft = listing.status === "DRAFT";
  const locked = listing.status === "PENDING_REVIEW" || listing.status === "SUSPENDED";
  const editHref = `/host/listings/${listing.id}/edit/${draft ? resumeStep(listing) : "review"}`;

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border">
      <div className="relative aspect-4/3 bg-muted">
        {listing.coverPhotoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- ảnh từ kho file
          <img
            src={listing.coverPhotoUrl}
            alt=""
            loading="lazy"
            decoding="async"
            className="size-full object-cover"
          />
        ) : (
          <div className="flex size-full items-center justify-center text-muted-foreground">
            <ImageIcon className="size-10" aria-hidden="true" />
          </div>
        )}
        <div className="absolute top-3 left-3">
          <ListingStatusBadge status={listing.status} />
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex flex-col gap-1">
          <h3 className="line-clamp-1 font-semibold">{listing.title ?? t("HostListings.untitled")}</h3>
          <p className="text-sm text-muted-foreground">
            {[listing.propertyType && t(`Listing.propertyType.${listing.propertyType}`), listing.province]
              .filter(Boolean)
              .join(" · ") || t("HostListings.noDetails")}
          </p>
        </div>
        {draft && (
          <p className="text-sm">
            {t("HostListings.progress", { done: listing.lastCompletedStep, total: LISTING_STEPS.length })}
          </p>
        )}
        {listing.status === "APPROVED" && (
          <p className="text-sm text-muted-foreground">{t("HostListings.waitingIdentity")}</p>
        )}
        {listing.status === "PENDING_REVIEW" && (
          <p className="text-sm text-muted-foreground">{t("HostListings.pending")}</p>
        )}
        {(listing.status === "REJECTED" || listing.status === "SUSPENDED") && listing.moderationReason && (
          <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {t("HostListings.reason", { reason: listing.moderationReason })}
          </p>
        )}
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
          {!locked && (
            <Link href={editHref} className={buttonVariants({ size: "sm" })}>
              {draft ? t("HostListings.continue") : t("HostListings.edit")}
            </Link>
          )}
          {!draft && (
            <Link
              href={`/host/listings/${listing.id}/calendar`}
              className={buttonVariants({ size: "sm", variant: "outline" })}
            >
              <CalendarDaysIcon data-icon="inline-start" aria-hidden="true" />
              {t("HostListings.calendar")}
            </Link>
          )}
          <ListingActions listing={listing} />
        </div>
      </div>
    </article>
  );
}
