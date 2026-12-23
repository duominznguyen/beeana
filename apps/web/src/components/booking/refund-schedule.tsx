"use client";

import type { RefundPeriod } from "@beeana/shared";
import { useFormatter, useTranslations } from "next-intl";
import { usePriceFormat } from "@/lib/format/use-price";

interface RefundScheduleProps {
  /** Các khoảng nối tiếp nhau từ bây giờ tới giờ nhận phòng, mỗi khoảng một mức hoàn */
  schedule: RefundPeriod[];
  currency: string;
}

/**
 * Bảng mốc hoàn tiền theo chính sách hủy: "Trước 14:00, 3 thg 1 · Hoàn 50% (600.000 ₫)".
 * Dòng cuối nhắc rằng sau giờ nhận phòng không hủy được.
 */
export function RefundSchedule({ schedule, currency }: RefundScheduleProps) {
  const t = useTranslations("RefundSchedule");
  const format = useFormatter();
  const { price } = usePriceFormat();
  const when = (iso: string) =>
    format.dateTime(new Date(iso), {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  function refund(period: RefundPeriod) {
    const amount = price(period.refundAmount, currency);
    if (period.excludesFirstNight) {
      return t("refundExceptFirstNight", { amount, percent: period.refundPercent });
    }
    if (period.refundPercent === 0) {
      return t("noRefund");
    }
    return t("refund", { percent: period.refundPercent, amount });
  }

  return (
    <ol className="flex flex-col divide-y rounded-xl border text-sm">
      {schedule.map((period, index) => (
        <li
          key={period.until}
          className="grid gap-1 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:gap-4"
        >
          <span className="font-medium">
            {index === schedule.length - 1
              ? t("beforeCheckIn", { date: when(period.until) })
              : t("before", { date: when(period.until) })}
          </span>
          <span
            className={
              period.refundPercent === 0 && !period.excludesFirstNight ? "text-muted-foreground" : ""
            }
          >
            {refund(period)}
          </span>
        </li>
      ))}
      <li className="grid gap-1 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:gap-4">
        <span className="font-medium">{t("afterCheckIn")}</span>
        <span className="text-muted-foreground">{t("noCancel")}</span>
      </li>
    </ol>
  );
}
