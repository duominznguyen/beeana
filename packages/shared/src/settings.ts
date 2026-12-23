import { z } from 'zod';
import type { CancellationPolicy } from './listings.js';
import { ValidationMessage as M } from './validation.js';

/*
 * Cấu hình hệ thống admin sửa được (A6): % phí host, hạn trả lời yêu cầu đặt, hạn viết đánh giá
 * và quy tắc của 4 chính sách hủy. Các giá trị này được chốt vào booking lúc đặt (phí, hạn trả lời,
 * quy tắc hủy) hoặc lúc chuyến đi hoàn tất (hạn đánh giá), nên sửa chỉ ảnh hưởng booking về sau.
 */

const int = (min: number, max: number) =>
  z
    .number({ error: M.required })
    .int({ error: M.outOfRange })
    .min(min, { error: M.outOfRange })
    .max(max, { error: M.outOfRange });

/** Phí host tối đa: 50% (basis points) */
export const HOST_FEE_BPS_MAX = 5000;
export const REQUEST_RESPONSE_HOURS_RANGE = { min: 1, max: 72 } as const;
export const REVIEW_WINDOW_DAYS_RANGE = { min: 1, max: 60 } as const;
export const CANCELLATION_TIERS_MAX = 5;
/** Mốc xa nhất của một mức hoàn tiền: 365 ngày trước giờ nhận phòng */
export const CANCELLATION_HOURS_MAX = 365 * 24;
export const GRACE_HOURS_RANGE = { min: 1, max: 168 } as const;
export const GRACE_MIN_DAYS_RANGE = { min: 0, max: 60 } as const;

/** Một mức hoàn tiền: khớp khi số giờ còn lại tới giờ nhận phòng >= minHoursBeforeCheckIn */
export const cancellationTierSchema = z.object({
  minHoursBeforeCheckIn: int(0, CANCELLATION_HOURS_MAX),
  refundPercent: int(0, 100),
  /** Không hoàn tiền đêm đầu (Flexible khi hủy sát ngày) */
  excludeFirstNight: z.boolean().optional(),
});
export type CancellationTier = z.infer<typeof cancellationTierSchema>;

export const cancellationRuleSchema = z
  .object({
    /** Hủy trong N giờ sau khi đặt VÀ còn >= M ngày tới ngày nhận phòng thì hoàn 100% */
    gracePeriod: z
      .object({
        hoursAfterBooking: int(GRACE_HOURS_RANGE.min, GRACE_HOURS_RANGE.max),
        minDaysBeforeCheckIn: int(GRACE_MIN_DAYS_RANGE.min, GRACE_MIN_DAYS_RANGE.max),
      })
      .optional(),
    /** Xét từ trên xuống, khớp mức đầu tiên */
    tiers: z.array(cancellationTierSchema).min(1, { error: M.required }).max(CANCELLATION_TIERS_MAX),
  })
  .superRefine((rule, ctx) => {
    // Lỗi thứ tự gắn vào mức phía trên: mức cuối luôn là giờ nhận phòng (form không cho sửa),
    // nên mức phía trên luôn là ô người dùng sửa được
    rule.tiers.forEach((tier, index) => {
      if (index > 0 && tier.minHoursBeforeCheckIn >= rule.tiers[index - 1].minHoursBeforeCheckIn) {
        ctx.addIssue({
          code: 'custom',
          path: ['tiers', index - 1, 'minHoursBeforeCheckIn'],
          message: M.cancellationTierOrder,
        });
      }
    });
    const last = rule.tiers.length - 1;
    if (last >= 0 && rule.tiers[last].minHoursBeforeCheckIn !== 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['tiers', last, 'minHoursBeforeCheckIn'],
        message: M.cancellationLastTier,
      });
    }
  });
export type CancellationRule = z.infer<typeof cancellationRuleSchema>;

export const cancellationPoliciesSchema = z.object({
  FLEXIBLE: cancellationRuleSchema,
  MODERATE: cancellationRuleSchema,
  FIRM: cancellationRuleSchema,
  STRICT: cancellationRuleSchema,
} satisfies Record<CancellationPolicy, typeof cancellationRuleSchema>);
export type CancellationPolicies = Record<CancellationPolicy, CancellationRule>;

export const EDITABLE_SETTING_KEYS = [
  'booking.hostFeeBps',
  'booking.requestResponseHours',
  'review.windowDays',
  'cancellation.policies',
] as const;
export type EditableSettingKey = (typeof EDITABLE_SETTING_KEYS)[number];

/** PUT /admin/settings: một key và giá trị mới */
export const updateSettingSchema = z.discriminatedUnion('key', [
  z.object({ key: z.literal('booking.hostFeeBps'), value: int(0, HOST_FEE_BPS_MAX) }),
  z.object({
    key: z.literal('booking.requestResponseHours'),
    value: int(REQUEST_RESPONSE_HOURS_RANGE.min, REQUEST_RESPONSE_HOURS_RANGE.max),
  }),
  z.object({
    key: z.literal('review.windowDays'),
    value: int(REVIEW_WINDOW_DAYS_RANGE.min, REVIEW_WINDOW_DAYS_RANGE.max),
  }),
  z.object({ key: z.literal('cancellation.policies'), value: cancellationPoliciesSchema }),
]);
export type UpdateSettingInput = z.infer<typeof updateSettingSchema>;
export type EditableSettingValue<K extends EditableSettingKey> = Extract<
  UpdateSettingInput,
  { key: K }
>['value'];

export interface AdminSettingEntry<T> {
  value: T;
  /** null khi chưa ai sửa (giá trị mặc định hoặc do seed nạp) */
  updatedAt: string | null;
  updatedBy: { id: string; firstName: string; lastName: string } | null;
}

/** GET /admin/settings */
export type AdminSettings = { [K in EditableSettingKey]: AdminSettingEntry<EditableSettingValue<K>> };

/** GET /settings/public: các giá trị hiển thị cho người dùng (câu chữ về chính sách hủy, hạn trả lời...) */
export interface PublicSettings {
  hostFeeBps: number;
  requestResponseHours: number;
  reviewWindowDays: number;
  cancellationPolicies: CancellationPolicies;
}
