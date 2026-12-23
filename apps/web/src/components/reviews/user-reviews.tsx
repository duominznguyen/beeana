import type { Paginated, PublicReview, ReviewAbout } from "@beeana/shared";
import { unstable_rethrow } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { apiFetch } from "@/lib/api/client";
import { ReviewList } from "./review-list";

/** Đánh giá về một người: khách viết khi người đó làm host, hoặc host viết khi người đó làm khách */
export async function UserReviews({
  userId,
  about,
  name,
}: {
  userId: string;
  about: ReviewAbout;
  name: string;
}) {
  const t = await getTranslations("Profile");
  const endpoint = `/users/${encodeURIComponent(userId)}/reviews?about=${about}`;
  let reviews: Paginated<PublicReview>;
  try {
    reviews = await apiFetch<Paginated<PublicReview>>(endpoint);
  } catch (error) {
    unstable_rethrow(error);
    console.error("Could not load user reviews", error);
    return <p className="text-muted-foreground">{t("reviewsUnavailable")}</p>;
  }
  return <ReviewList initial={reviews} endpoint={endpoint} responderName={name} showListing columns={1} />;
}
