import type { CancellationRule } from '@beeana/shared';
import type { Prisma } from '../generated/prisma/client.js';

/*
 * Tiền hoàn khi khách hủy (FEATURES mục 5, "Chính sách hủy") và tiền host nhận.
 * Hàm thuần: mọi mốc thời gian truyền vào, không đọc đồng hồ.
 */

const HOUR_MS = 3_600_000;

/** Quy tắc hủy đã chốt vào booking lúc đặt (cột `cancellationRule`, đã kiểm tra khi admin lưu cấu hình) */
export function bookingCancellationRule(booking: { cancellationRule: Prisma.JsonValue }): CancellationRule {
  return booking.cancellationRule as unknown as CancellationRule;
}

export interface RefundInput {
  /** Tổng khách trả (sau giảm giá) */
  total: number;
  /** Tạm tính trước giảm giá */
  subtotal: number;
  /** Giá đêm đầu trước giảm giá */
  firstNightPrice: number;
  /** Giờ nhận phòng */
  checkInAt: Date;
  /** Lúc khách đặt (hoàn tất thanh toán); xem trước khi chưa đặt thì dùng thời điểm hiện tại */
  bookedAt: Date;
}

export interface RefundOutcome {
  refundPercent: number;
  excludesFirstNight: boolean;
  refundAmount: number;
}

export interface RefundPeriodOutcome extends RefundOutcome {
  /** Áp dụng khi hủy trước thời điểm này */
  until: Date;
}

/** Phần tiền của đêm đầu trong tổng khách trả: chia đều mức giảm giá cho từng đêm */
function firstNightShare(input: RefundInput): number {
  if (input.subtotal <= 0) {
    return 0;
  }
  return Math.round((input.firstNightPrice * input.total) / input.subtotal);
}

function outcome(input: RefundInput, refundPercent: number, excludesFirstNight: boolean): RefundOutcome {
  const base = excludesFirstNight ? Math.max(0, input.total - firstNightShare(input)) : input.total;
  const refundAmount = Math.min(input.total, Math.round((base * refundPercent) / 100));
  return { refundPercent, excludesFirstNight, refundAmount };
}

/** Mức hoàn nếu hủy lúc `now`; null khi đã tới giờ nhận phòng (MVP không cho hủy sau đó) */
export function refundFor(input: RefundInput, rule: CancellationRule, now: Date): RefundOutcome | null {
  const msBefore = input.checkInAt.getTime() - now.getTime();
  if (msBefore <= 0) {
    return null;
  }
  const hoursBefore = msBefore / HOUR_MS;
  const grace = rule.gracePeriod;
  if (
    grace &&
    now.getTime() - input.bookedAt.getTime() <= grace.hoursAfterBooking * HOUR_MS &&
    hoursBefore >= grace.minDaysBeforeCheckIn * 24
  ) {
    return outcome(input, 100, false);
  }
  const tier = rule.tiers.find((candidate) => hoursBefore >= candidate.minHoursBeforeCheckIn);
  return tier ? outcome(input, tier.refundPercent, tier.excludeFirstNight ?? false) : outcome(input, 0, false);
}

/**
 * Các khoảng hủy từ `now` tới giờ nhận phòng, mỗi khoảng một mức hoàn (cho trang đặt phòng và xem trước khi hủy).
 * Khoảng liền nhau có cùng mức được gộp lại.
 */
export function refundSchedule(input: RefundInput, rule: CancellationRule, now: Date): RefundPeriodOutcome[] {
  const end = input.checkInAt.getTime();
  const start = now.getTime();
  if (start >= end) {
    return [];
  }
  const boundaries = new Set<number>([end]);
  for (const tier of rule.tiers) {
    boundaries.add(end - tier.minHoursBeforeCheckIn * HOUR_MS);
  }
  if (rule.gracePeriod) {
    boundaries.add(
      Math.min(
        input.bookedAt.getTime() + rule.gracePeriod.hoursAfterBooking * HOUR_MS,
        end - rule.gracePeriod.minDaysBeforeCheckIn * 24 * HOUR_MS,
      ),
    );
  }
  const points = [...boundaries].filter((point) => point > start && point <= end).sort((a, b) => a - b);

  const periods: RefundPeriodOutcome[] = [];
  let segmentStart = start;
  for (const until of points) {
    // Đúng tại mốc vẫn thuộc mức trước (so sánh >=), nên xét ngay sau điểm bắt đầu của khoảng
    const at = segmentStart === start ? segmentStart : segmentStart + 1;
    const current = refundFor(input, rule, new Date(at));
    if (current) {
      const previous = periods.at(-1);
      if (
        previous &&
        previous.refundPercent === current.refundPercent &&
        previous.excludesFirstNight === current.excludesFirstNight
      ) {
        previous.until = new Date(until);
      } else {
        periods.push({ ...current, until: new Date(until) });
      }
    }
    segmentStart = until;
  }
  return periods;
}

/**
 * Phí host và tiền host nhận, tính trên số tiền khách thực trả sau khi trừ tiền hoàn:
 * hoàn 100% thì phí bằng 0 và host nhận 0.
 */
export function hostEarnings(
  total: number,
  refundAmount: number,
  hostFeeBps: number,
): { hostFeeAmount: number; hostPayout: number } {
  const kept = Math.max(0, total - refundAmount);
  const hostFeeAmount = Math.round((kept * hostFeeBps) / 10_000);
  return { hostFeeAmount, hostPayout: kept - hostFeeAmount };
}
