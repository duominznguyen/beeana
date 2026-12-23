import { REVIEW_CATEGORIES, REVIEW_MAX_RATING, type ReviewSummary } from "@beeana/shared";
import { StarIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

/** Điểm trung bình, số đánh giá và điểm từng tiêu chí của một chỗ ở */
export function RatingSummary({ summary }: { summary: ReviewSummary }) {
  const t = useTranslations("Reviews");
  const format = useFormatter();
  const score = (value: number) =>
    format.number(value, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  return (
    <div className="flex flex-col gap-5">
      {summary.ratingAvg !== null && (
        <p className="flex items-center gap-2 text-xl font-semibold">
          <StarIcon className="size-5 fill-current" aria-hidden="true" />
          {t("summary", {
            rating: format.number(summary.ratingAvg, { maximumFractionDigits: 2 }),
            count: summary.reviewCount,
          })}
        </p>
      )}
      {summary.categories && (
        <dl className="grid gap-x-10 gap-y-3 sm:grid-cols-2">
          {REVIEW_CATEGORIES.map((category) => {
            const value = summary.categories![category];
            return (
              <div
                key={category}
                className="grid grid-cols-[minmax(0,1fr)_6rem_2rem] items-center gap-3 text-sm"
              >
                <dt>{t(`category.${category}`)}</dt>
                <div className="h-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                  <div
                    className="h-full rounded-full bg-foreground"
                    style={{ width: `${(value / REVIEW_MAX_RATING) * 100}%` }}
                  />
                </div>
                <dd className="text-right font-medium tabular-nums">{score(value)}</dd>
              </div>
            );
          })}
        </dl>
      )}
    </div>
  );
}
