"use client";

import {
  REVIEW_CATEGORIES,
  REVIEW_CATEGORY_FIELDS,
  REVIEW_COMMENT_MAX_LENGTH,
  guestReviewSchema,
  hostReviewSchema,
  type BookingReview,
} from "@beeana/shared";
import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { FormError } from "@/components/forms/form-error";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextAreaField } from "@/components/forms/text-field";
import { useRouter } from "@/i18n/navigation";
import { apiFetch } from "@/lib/api/client";
import { useApiForm } from "@/lib/forms/use-api-form";
import { StarRatingInput } from "./star-rating-input";

interface ReviewFormProps {
  /** Khách đánh giá chỗ ở và host (tổng + 6 tiêu chí), hay host đánh giá khách (chỉ điểm tổng) */
  audience: "guest" | "host";
  bookingId: string;
  /** Tên bên được đánh giá */
  counterpartName: string;
  /** Bài đã viết (đang sửa) */
  initial: BookingReview | null;
  /** Hạn viết, đã định dạng */
  deadline: string;
  /** Trang quay về sau khi gửi */
  returnHref: string;
}

/** Viết hoặc sửa đánh giá; gửi xong quay về trang chuyến đi/đặt phòng */
export function ReviewForm({
  audience,
  bookingId,
  counterpartName,
  initial,
  deadline,
  returnHref,
}: ReviewFormProps) {
  const t = useTranslations("Reviews.form");
  const tReviews = useTranslations("Reviews");
  const router = useRouter();
  const [navigating, startNavigation] = useTransition();
  const guest = audience === "guest";
  const { onSubmit, fieldErrors, error, pending } = useApiForm(
    guest ? guestReviewSchema : hostReviewSchema,
    async (data) => {
      await apiFetch(guest ? `/trips/${bookingId}/review` : `/host/reservations/${bookingId}/review`, {
        method: "PUT",
        json: data,
      });
      startNavigation(() => router.push(returnHref));
    },
  );
  const name = counterpartName;

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-8">
      <StarRatingInput
        name="overallRating"
        size="lg"
        legend={guest ? t("overallGuest") : t("overallHost", { name })}
        defaultValue={initial?.overallRating}
        error={fieldErrors.overallRating}
      />

      {guest && (
        <section className="flex flex-col gap-5">
          <h2 className="text-lg font-semibold">{t("categoriesTitle")}</h2>
          <div className="grid gap-6 sm:grid-cols-2">
            {REVIEW_CATEGORIES.map((category) => {
              const field = REVIEW_CATEGORY_FIELDS[category];
              return (
                <StarRatingInput
                  key={category}
                  name={field}
                  legend={tReviews(`category.${category}`)}
                  description={tReviews(`categoryHint.${category}`)}
                  defaultValue={initial?.categories?.[category]}
                  error={fieldErrors[field]}
                />
              );
            })}
          </div>
        </section>
      )}

      <TextAreaField
        name="comment"
        label={guest ? t("commentGuest") : t("commentHost", { name })}
        description={guest ? t("commentGuestHint", { name }) : t("commentHostHint", { name })}
        rows={6}
        maxLength={REVIEW_COMMENT_MAX_LENGTH}
        defaultValue={initial?.comment}
        error={fieldErrors.comment}
      />

      <p className="rounded-xl bg-muted/60 p-4 text-sm text-muted-foreground">
        {t("hiddenUntil", { name, deadline })}
      </p>

      <FormError error={error} />
      <div>
        <SubmitButton pending={pending || navigating} size="lg">
          {initial ? t("save") : t("submit")}
        </SubmitButton>
      </div>
    </form>
  );
}
