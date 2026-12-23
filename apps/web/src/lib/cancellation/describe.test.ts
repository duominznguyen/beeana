import type { CancellationPolicies, CancellationRule } from "@beeana/shared";
import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import messages from "../../../messages/vi.json";
import { cancellationSentences } from "./describe";

const t = createTranslator({ locale: "vi", messages, namespace: "CancellationRule.sentences" });

function text(rule: CancellationRule): string {
  return cancellationSentences(rule)
    .map((sentence) => t(sentence.key, sentence.values))
    .join(" ");
}

/** Giá trị mặc định của cấu hình (apps/api/src/settings/setting-defaults.ts) */
const defaults: CancellationPolicies = {
  FLEXIBLE: {
    tiers: [
      { minHoursBeforeCheckIn: 24, refundPercent: 100 },
      { minHoursBeforeCheckIn: 0, refundPercent: 100, excludeFirstNight: true },
    ],
  },
  MODERATE: {
    tiers: [
      { minHoursBeforeCheckIn: 120, refundPercent: 100 },
      { minHoursBeforeCheckIn: 0, refundPercent: 50 },
    ],
  },
  FIRM: {
    tiers: [
      { minHoursBeforeCheckIn: 720, refundPercent: 100 },
      { minHoursBeforeCheckIn: 168, refundPercent: 50 },
      { minHoursBeforeCheckIn: 0, refundPercent: 0 },
    ],
  },
  STRICT: {
    gracePeriod: { hoursAfterBooking: 48, minDaysBeforeCheckIn: 14 },
    tiers: [
      { minHoursBeforeCheckIn: 168, refundPercent: 50 },
      { minHoursBeforeCheckIn: 0, refundPercent: 0 },
    ],
  },
};

describe("cancellationSentences", () => {
  it("describes the four default policies", () => {
    expect(text(defaults.FLEXIBLE)).toBe(
      "Hoàn tiền đầy đủ nếu hủy trước giờ nhận phòng ít nhất 24 giờ. Sau đó hoàn toàn bộ trừ đêm đầu.",
    );
    expect(text(defaults.MODERATE)).toBe(
      "Hoàn tiền đầy đủ nếu hủy trước giờ nhận phòng ít nhất 5 ngày. Sau đó hoàn 50%.",
    );
    expect(text(defaults.FIRM)).toBe(
      "Hoàn tiền đầy đủ nếu hủy trước giờ nhận phòng ít nhất 30 ngày. " +
        "Hoàn 50% nếu hủy trước giờ nhận phòng ít nhất 7 ngày. Sau đó không hoàn tiền.",
    );
    expect(text(defaults.STRICT)).toBe(
      "Hoàn tiền đầy đủ nếu hủy trong 48 giờ sau khi đặt và còn ít nhất 14 ngày tới ngày nhận phòng. " +
        "Hoàn 50% nếu hủy trước giờ nhận phòng ít nhất 7 ngày. Sau đó không hoàn tiền.",
    );
  });

  it("follows whatever rule the admin saves", () => {
    expect(text({ tiers: [{ minHoursBeforeCheckIn: 0, refundPercent: 100 }] })).toBe(
      "Hoàn tiền đầy đủ nếu hủy trước giờ nhận phòng.",
    );
    expect(text({ tiers: [{ minHoursBeforeCheckIn: 0, refundPercent: 0 }] })).toBe(
      "Không hoàn tiền khi hủy.",
    );
    expect(
      text({
        tiers: [
          { minHoursBeforeCheckIn: 36, refundPercent: 80, excludeFirstNight: true },
          { minHoursBeforeCheckIn: 0, refundPercent: 30, excludeFirstNight: true },
        ],
      }),
    ).toBe(
      "Hoàn 80% sau khi trừ đêm đầu nếu hủy trước giờ nhận phòng ít nhất 36 giờ. " +
        "Sau đó hoàn 30% sau khi trừ đêm đầu.",
    );
    expect(text({ tiers: [{ minHoursBeforeCheckIn: 0, refundPercent: 0, excludeFirstNight: true }] })).toBe(
      "Không hoàn tiền khi hủy.",
    );
  });
});
