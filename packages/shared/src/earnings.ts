import { z } from 'zod';
import { paginationQuerySchema } from './pagination.js';
import { ValidationMessage as M } from './validation.js';

/*
 * Thu nhập của host (H7) và payout giả lập. Mỗi booking được chi một lần, sau giờ nhận phòng
 * `payout.delayHoursAfterCheckIn` giờ, vào phương thức nhận tiền mặc định. Chưa có phương thức thì
 * khoản chi được giữ lại cho tới khi host thêm. Không có tiền thật nào được chuyển.
 */

/** Số phương thức nhận tiền tối đa của một host */
export const PAYOUT_METHOD_LIMIT = 5;

const label = z
  .string({ error: M.required })
  .trim()
  .min(1, { error: M.required })
  .max(100, { error: M.tooLong });

/** Thêm tài khoản ngân hàng nhận tiền. Chỉ 4 số cuối được lưu lại (giả lập). */
export const payoutMethodSchema = z.object({
  bankName: label,
  accountHolderName: label,
  accountNumber: z
    .string({ error: M.required })
    .transform((value) => value.replace(/[\s.-]/g, ''))
    .pipe(z.string().regex(/^\d{6,20}$/, { error: M.accountNumberInvalid })),
});
export type PayoutMethodInput = z.infer<typeof payoutMethodSchema>;

export interface PayoutMethodDto {
  id: string;
  bankName: string;
  accountHolderName: string;
  accountLast4: string;
  isDefault: boolean;
  createdAt: string;
}

export const earningsQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
});
export type EarningsQuery = z.infer<typeof earningsQuerySchema>;

export const PAYOUT_STATUSES = ['SCHEDULED', 'PAID', 'CANCELLED'] as const;
export type PayoutStatus = (typeof PAYOUT_STATUSES)[number];

/** Khoản sắp nhận: booking đã xác nhận chưa tới ngày chi, hoặc khoản đã tới hạn nhưng đang giữ */
export interface UpcomingPayout {
  bookingId: string;
  code: string;
  listing: { id: string; title: string };
  guestName: string;
  checkIn: string;
  checkOut: string;
  amount: number;
  currency: string;
  /** Lúc dự kiến chi (giờ nhận phòng + thời gian chờ) */
  expectedAt: string;
  /** Đã tới hạn nhưng chưa có phương thức nhận tiền */
  held: boolean;
}

export interface EarningsMonth {
  /** 1–12 */
  month: number;
  paid: number;
  upcoming: number;
}

export interface EarningsByListing {
  listing: { id: string; title: string };
  paid: number;
  upcoming: number;
  /** Số chuyến có khoản chi trong năm */
  stays: number;
}

/** Báo cáo thu nhập theo năm, nhóm theo ngày chi (giờ Việt Nam) */
export interface HostEarnings {
  year: number;
  /** Các năm có dữ liệu, mới nhất trước (luôn có năm hiện tại) */
  years: number[];
  currency: string;
  totals: {
    /** Đã nhận trong năm */
    paid: number;
    /** Tất cả khoản chưa nhận (gồm khoản đang giữ) */
    upcoming: number;
    /** Khoản đã tới hạn nhưng đang giữ vì chưa có phương thức nhận tiền */
    held: number;
  };
  months: EarningsMonth[];
  byListing: EarningsByListing[];
  /** Các khoản sắp nhận gần nhất */
  upcoming: UpcomingPayout[];
  hasPayoutMethod: boolean;
}

export interface PayoutDto {
  id: string;
  status: PayoutStatus;
  amount: number;
  currency: string;
  scheduledAt: string;
  paidAt: string | null;
  booking: { id: string; code: string; checkIn: string; checkOut: string };
  listing: { id: string; title: string };
  guestName: string;
  /** Tài khoản đã nhận (chụp lại lúc chi); null khi chưa chi */
  method: { bankName: string; accountLast4: string } | null;
}

export const payoutsQuerySchema = paginationQuerySchema;
export type PayoutsQuery = z.infer<typeof payoutsQuerySchema>;
