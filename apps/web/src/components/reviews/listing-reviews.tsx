import type { ListingReviews } from "@beeana/shared";
import { unstable_rethrow } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { apiFetch } from "@/lib/api/client";
import { RatingSummary } from "./rating-summary";
import { ReviewList } from "./review-list";

/**
 * Đánh giá của một chỗ ở (không phụ thuộc người xem, không gửi cookie). Tải riêng sau phần chính
 * của trang; lỗi thì chỉ phần này báo không tải được.
 */
export async function ListingReviewsSection({
  listingId,
  hostName,
}: {
  listingId: string;
  hostName: string;
}) {
  const t = await getTranslations("ListingPage");
  const endpoint = `/listings/${encodeURIComponent(listingId)}/reviews`;
  let reviews: ListingReviews;
  try {
    reviews = await apiFetch<ListingReviews>(endpoint);
  } catch (error) {
    unstable_rethrow(error);
    console.error("Could not load listing reviews", error);
    return <p className="text-muted-foreground">{t("reviewsUnavailable")}</p>;
  }
  if (reviews.items.length === 0) {
    return <p className="text-muted-foreground">{t("noReviews")}</p>;
  }
  return (
    <div className="flex flex-col gap-10">
      <RatingSummary summary={reviews} />
      <ReviewList initial={reviews} endpoint={endpoint} responderName={hostName} />
    </div>
  );
}
