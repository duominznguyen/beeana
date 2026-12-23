import type { SuperhostMeets, SuperhostStatus } from "@beeana/shared";
import { AwardIcon, CircleCheckIcon, CircleIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { dayToDate } from "@/lib/calendar/month";
import { cn } from "@/lib/utils";

/**
 * Tiến độ Chủ nhà siêu cấp trên số liệu 12 tháng tới hôm nay: từng tiêu chí, số hiện tại, mức cần đạt,
 * và ngày xét kế tiếp. Đạt/chưa đạt có biểu tượng kèm chữ, không chỉ dựa vào màu.
 */
export function SuperhostCard({ status }: { status: SuperhostStatus }) {
  const t = useTranslations("Superhost");
  const format = useFormatter();
  const { stats, criteria, meets } = status;
  const day = (value: string) =>
    format.dateTime(dayToDate(value), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const percent = (value: number) => format.number(value, { style: "percent", maximumFractionDigits: 1 });
  const rows: { key: keyof SuperhostMeets; label: string; value: string; target: string }[] = [
    {
      key: "rating",
      label: t("rating"),
      value:
        stats.ratingAvg === null
          ? t("noRating")
          : format.number(stats.ratingAvg, { maximumFractionDigits: 2 }),
      target: t("ratingTarget", { min: format.number(criteria.minRatingAvg) }),
    },
    {
      key: "stays",
      label: t("stays"),
      value: t("staysValue", { stays: stats.completedStays, nights: stats.totalNights }),
      target: t("staysTarget", {
        stays: criteria.minCompletedStays,
        altStays: criteria.altMinStays,
        altNights: criteria.altMinNights,
      }),
    },
    {
      key: "cancellation",
      label: t("cancellation"),
      value: percent(stats.cancellationRate),
      target: t("cancellationTarget", { max: percent(criteria.maxCancellationRate) }),
    },
    {
      key: "response",
      label: t("response"),
      value: stats.responseRate === null ? t("noResponses") : percent(stats.responseRate),
      target: t("responseTarget", { min: percent(criteria.minResponseRate) }),
    },
  ];

  return (
    <section className="flex flex-col gap-5 rounded-2xl border p-6" aria-labelledby="superhost-title">
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-full",
            status.isSuperhost ? "bg-primary text-primary-foreground" : "bg-muted",
          )}
          aria-hidden="true"
        >
          <AwardIcon className="size-5" />
        </span>
        <div className="flex flex-col gap-0.5">
          <h2 id="superhost-title" className="font-semibold">
            {status.isSuperhost ? t("titleSuperhost") : t("title")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {status.isSuperhost && status.since
              ? t("since", {
                  date: format.dateTime(new Date(status.since), { month: "long", year: "numeric" }),
                })
              : t("period", { start: day(status.periodStart), end: day(status.periodEnd) })}
          </p>
        </div>
      </div>

      <ul className="flex flex-col gap-4">
        {rows.map((row) => (
          <li key={row.key} className="flex gap-3">
            {meets[row.key] ? (
              <CircleCheckIcon
                className="mt-0.5 size-4 shrink-0 text-emerald-700 dark:text-emerald-400"
                aria-hidden="true"
              />
            ) : (
              <CircleIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            )}
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm">
              <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="font-medium">{row.label}</span>
                <span className="font-medium">{row.value}</span>
              </span>
              <span className="text-muted-foreground">
                {meets[row.key] ? t("met") : t("notMet")} · {row.target}
              </span>
            </div>
          </li>
        ))}
      </ul>

      <p className="border-t pt-4 text-sm text-muted-foreground">
        {t("nextEvaluation", { date: day(status.nextEvaluationOn) })}
        {status.lastEvaluation && (
          <>
            {" "}
            {status.lastEvaluation.qualified
              ? t("lastQualified", { date: day(status.lastEvaluation.periodEnd) })
              : t("lastNotQualified", { date: day(status.lastEvaluation.periodEnd) })}
          </>
        )}
      </p>
    </section>
  );
}
