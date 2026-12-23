import { reviewPath, type BookingReviewState } from "@beeana/shared";
import { PencilIcon, StarIcon } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { BookingReviewCard } from "./review-card";
import { ReviewResponseForm } from "./review-response-form";

interface BookingReviewSectionProps {
  /** Người xem là khách (trang chuyến đi) hay host (trang đặt phòng) */
  audience: "guest" | "host";
  bookingId: string;
  state: BookingReviewState;
  /** Tên bên kia */
  counterpartName: string;
}

/**
 * Đánh giá của một chuyến đi đã hoàn tất, theo trạng thái: mời viết (kèm hạn), đã gửi và chờ công bố,
 * đã công bố (hai bài; host trả lời được bài của khách), hết hạn. Chuyến chưa hoàn tất thì không hiện gì.
 */
export async function BookingReviewSection({
  audience,
  bookingId,
  state,
  counterpartName,
}: BookingReviewSectionProps) {
  if (state.status === "NOT_YET") {
    return null;
  }
  const [t, format] = await Promise.all([getTranslations("Reviews.section"), getFormatter()]);
  const name = counterpartName;
  const guest = audience === "guest";
  const deadline = state.deadline
    ? format.dateTime(new Date(state.deadline), { dateStyle: "medium", timeStyle: "short" })
    : "";
  const href = reviewPath(audience, bookingId);
  // Lời trả lời luôn là của host: khách thấy "Phản hồi của {host}", host thấy "Phản hồi của bạn"
  const responseLabel = guest ? t("responseFrom", { name }) : t("yourResponse");

  const mine = state.mine && (
    <BookingReviewCard review={state.mine} title={t("yours")} responseLabel={responseLabel} />
  );
  const theirs = state.theirs && (
    <BookingReviewCard review={state.theirs} title={t("theirs", { name })} responseLabel={responseLabel}>
      {!guest && state.theirs.type === "GUEST_TO_HOST" && !state.theirs.response && !state.theirs.hidden && (
        <ReviewResponseForm reviewId={state.theirs.id} guestName={name} />
      )}
    </BookingReviewCard>
  );

  return (
    <section className="flex flex-col gap-4" aria-labelledby="booking-review-title">
      <h2 id="booking-review-title" className="text-xl font-semibold">
        {t("title")}
      </h2>
      {state.status === "OPEN" && (
        <div className="flex flex-col items-start gap-3 rounded-xl bg-muted/60 p-4 sm:p-5">
          <p>{guest ? t("openGuest", { name }) : t("openHost", { name })}</p>
          {state.counterpartSubmitted && <p className="font-medium">{t("counterpartSubmitted", { name })}</p>}
          <p className="text-sm text-muted-foreground">{t("deadline", { deadline })}</p>
          <Link href={href} className={buttonVariants()}>
            <StarIcon data-icon="inline-start" aria-hidden="true" />
            {t("write")}
          </Link>
        </div>
      )}
      {state.status === "SUBMITTED" && (
        <>
          <p className="text-sm text-muted-foreground">
            {state.editable ? t("submitted", { name, deadline }) : t("publishing")}
          </p>
          {mine}
          {state.editable && (
            <Link href={href} className={buttonVariants({ variant: "outline", className: "w-fit" })}>
              <PencilIcon data-icon="inline-start" aria-hidden="true" />
              {t("edit")}
            </Link>
          )}
        </>
      )}
      {(state.status === "PUBLISHED" || state.status === "CLOSED") && (
        <>
          {state.status === "CLOSED" && <p className="text-sm text-muted-foreground">{t("closed")}</p>}
          {theirs}
          {mine}
          {state.status === "PUBLISHED" && !state.theirs && (
            <p className="text-sm text-muted-foreground">{t("noTheirs", { name })}</p>
          )}
        </>
      )}
    </section>
  );
}
