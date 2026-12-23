import type { CancellationRule } from "@beeana/shared";
import type messages from "../../../messages/vi.json";

export type CancellationSentenceKey = keyof (typeof messages)["CancellationRule"]["sentences"];

export interface CancellationSentence {
  key: CancellationSentenceKey;
  values: Record<string, number>;
}

/** Mốc dưới 2 ngày ghi bằng giờ (24 giờ), từ 2 ngày trở lên và chẵn ngày thì ghi bằng ngày (5 ngày) */
function duration(hours: number): { unit: "Days" | "Hours"; count: number } {
  return hours >= 48 && hours % 24 === 0
    ? { unit: "Days", count: hours / 24 }
    : { unit: "Hours", count: hours };
}

/**
 * Các câu mô tả một quy tắc hủy (namespace "CancellationRule.sentences"), dựng từ cấu hình admin đặt (A6)
 * hoặc quy tắc đã chốt trên booking, thay cho câu viết sẵn. Thứ tự câu theo thứ tự xét: thời gian ân hạn,
 * rồi các mức từ xa tới gần giờ nhận phòng.
 */
export function cancellationSentences(rule: CancellationRule): CancellationSentence[] {
  const sentences: CancellationSentence[] = [];
  if (rule.gracePeriod) {
    sentences.push({
      key: "grace",
      values: { hours: rule.gracePeriod.hoursAfterBooking, days: rule.gracePeriod.minDaysBeforeCheckIn },
    });
  }
  rule.tiers.forEach((tier, index) => {
    // Không hoàn gì thì "trừ đêm đầu" không còn ý nghĩa
    const exceptFirstNight = tier.excludeFirstNight === true && tier.refundPercent > 0;
    const suffix = exceptFirstNight ? "ExceptFirstNight" : "";
    const percent = tier.refundPercent;
    if (tier.minHoursBeforeCheckIn > 0) {
      const { unit, count } = duration(tier.minHoursBeforeCheckIn);
      sentences.push({ key: `tier${unit}${suffix}`, values: { percent, count } });
    } else if (index === 0) {
      sentences.push({ key: `only${suffix}`, values: { percent } });
    } else {
      sentences.push({ key: `after${suffix}`, values: { percent } });
    }
  });
  return sentences;
}
