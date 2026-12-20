import type { CancellationPolicy } from '@beeana/shared';

/*
 * Cấu hình hệ thống (A6) với giá trị mặc định theo docs/FEATURES.md mục 5.
 * prisma/seed.ts nạp các giá trị này vào bảng SystemSetting; SettingsService dùng chúng khi bảng
 * chưa có key (vd CI không chạy seed). Admin chỉnh trong DB thì seed không ghi đè.
 */

/** Một mức hoàn tiền: khớp khi số giờ còn lại tới giờ nhận phòng >= minHoursBeforeCheckIn */
export interface CancellationTier {
  minHoursBeforeCheckIn: number;
  refundPercent: number;
  /** Không hoàn tiền đêm đầu (Flexible khi hủy sát ngày) */
  excludeFirstNight?: boolean;
}

export interface CancellationRule {
  /** Hủy trong N giờ sau khi đặt VÀ còn >= M ngày tới giờ nhận phòng thì hoàn 100% */
  gracePeriod?: { hoursAfterBooking: number; minDaysBeforeCheckIn: number };
  /** Xét từ trên xuống, khớp mức đầu tiên */
  tiers: CancellationTier[];
}

export type CancellationPolicies = Record<CancellationPolicy, CancellationRule>;

export interface SuperhostCriteria {
  minRatingAvg: number;
  minCompletedStays: number;
  /** Hoặc ít nhất altMinStays chuyến với tổng >= altMinNights đêm */
  altMinStays: number;
  altMinNights: number;
  maxCancellationRate: number;
  minResponseRate: number;
}

export const SETTING_DEFAULTS = {
  /** Phí host, basis points (1500 = 15%) */
  'booking.hostFeeBps': 1500,
  /** Hạn host trả lời Request to Book */
  'booking.requestResponseHours': 24,
  /** Thời gian giữ lịch khi khách đang ở cổng thanh toán */
  'booking.paymentWindowMinutes': 15,
  /** Hạn viết đánh giá sau check-out */
  'review.windowDays': 14,
  /** Payout giả lập được chi sau check-in bao lâu */
  'payout.delayHoursAfterCheckIn': 24,
  /** Email báo tin nhắn mới chỉ gửi sau chừng này phút nếu người nhận vẫn chưa đọc */
  'message.emailDelayMinutes': 5,
  'discount.weeklyMinNights': 7,
  'discount.monthlyMinNights': 28,
  'discount.newListingPromo': { percent: 20, bookings: 3 },
  /** Chính sách hủy khi khách hủy trước giờ nhận phòng */
  'cancellation.policies': {
    FLEXIBLE: {
      tiers: [
        { minHoursBeforeCheckIn: 24, refundPercent: 100 },
        { minHoursBeforeCheckIn: 0, refundPercent: 100, excludeFirstNight: true },
      ],
    },
    MODERATE: {
      tiers: [
        { minHoursBeforeCheckIn: 5 * 24, refundPercent: 100 },
        { minHoursBeforeCheckIn: 0, refundPercent: 50 },
      ],
    },
    FIRM: {
      tiers: [
        { minHoursBeforeCheckIn: 30 * 24, refundPercent: 100 },
        { minHoursBeforeCheckIn: 7 * 24, refundPercent: 50 },
        { minHoursBeforeCheckIn: 0, refundPercent: 0 },
      ],
    },
    STRICT: {
      gracePeriod: { hoursAfterBooking: 48, minDaysBeforeCheckIn: 14 },
      tiers: [
        { minHoursBeforeCheckIn: 7 * 24, refundPercent: 50 },
        { minHoursBeforeCheckIn: 0, refundPercent: 0 },
      ],
    },
  } as CancellationPolicies,
  /** Tiêu chí Superhost (H8), xét trên dữ liệu 12 tháng gần nhất */
  'superhost.criteria': {
    minRatingAvg: 4.8,
    minCompletedStays: 10,
    altMinStays: 3,
    altMinNights: 100,
    maxCancellationRate: 0.01,
    minResponseRate: 0.9,
  } as SuperhostCriteria,
};

export type SettingKey = keyof typeof SETTING_DEFAULTS;
export type SettingValue<K extends SettingKey> = (typeof SETTING_DEFAULTS)[K];
