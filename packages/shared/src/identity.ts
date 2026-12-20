import { z } from 'zod';
import { imageUploadRequestSchema } from './images.js';
import { LISTING_MAX_GUESTS, dateField } from './listings.js';
import { paginationQuerySchema } from './pagination.js';
import { ValidationMessage as M } from './validation.js';

/*
 * Xác minh danh tính giả lập (C8, A8). Ảnh giấy tờ và selfie nằm ở bucket riêng tư,
 * chỉ admin xem được qua URL tạm thời, và mỗi lần xem đều được ghi log.
 */

export const IDENTITY_DOCUMENT_TYPES = ['NATIONAL_ID', 'PASSPORT', 'DRIVER_LICENSE'] as const;
export type IdentityDocumentType = (typeof IDENTITY_DOCUMENT_TYPES)[number];

/** CCCD và bằng lái cần cả ảnh mặt sau; hộ chiếu chỉ cần trang có ảnh */
export function identityDocumentNeedsBack(type: IdentityDocumentType): boolean {
  return type !== 'PASSPORT';
}

export const IDENTITY_STATUSES = ['PENDING', 'VERIFIED', 'REJECTED'] as const;
export type IdentityVerificationStatus = (typeof IDENTITY_STATUSES)[number];

export const IDENTITY_IMAGE_MAX_BYTES = 10 * 1024 * 1024;
export const IDENTITY_MIN_AGE = 18;
export const LEGAL_NAME_MAX_LENGTH = 100;

/** Ảnh nào của hồ sơ: mặt trước, mặt sau, selfie */
export const IDENTITY_IMAGE_KINDS = ['front', 'back', 'selfie'] as const;
export type IdentityImageKind = (typeof IDENTITY_IMAGE_KINDS)[number];

export const identityUploadRequestSchema = imageUploadRequestSchema(IDENTITY_IMAGE_MAX_BYTES).extend({
  kind: z.enum(IDENTITY_IMAGE_KINDS),
});
export type IdentityUploadRequest = z.infer<typeof identityUploadRequestSchema>;

/** Tuổi tròn năm tại `today` của người sinh ngày `dateOfBirth` (cả hai dạng "YYYY-MM-DD") */
export function ageOn(dateOfBirth: string, today: string): number {
  const [by, bm, bd] = dateOfBirth.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

/** Ngày hôm nay theo giờ Việt Nam, dạng "YYYY-MM-DD" */
export function todayInVietnam(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(now);
}

/**
 * Kỳ ở khách đang đặt dở khi bị yêu cầu xác minh danh tính (G4, C4). Lưu cùng hồ sơ để khi được duyệt,
 * thông báo có link quay lại đúng trang đặt phòng. Không kiểm tra ngày quá khứ: trang đặt tự xử lý.
 */
export const resumeStaySchema = z
  .object({
    listingId: z.uuid(),
    checkIn: dateField,
    checkOut: dateField,
    guests: z.number().int().min(1).max(LISTING_MAX_GUESTS),
  })
  .refine((data) => data.checkIn < data.checkOut, { path: ['checkOut'], error: M.dateRangeInvalid });
export type ResumeStay = z.infer<typeof resumeStaySchema>;

/** Trang đặt phòng của kỳ ở đang dở (đường dẫn chưa có tiền tố ngôn ngữ) */
export function checkoutPath(stay: ResumeStay): string {
  const query = new URLSearchParams({
    checkIn: stay.checkIn,
    checkOut: stay.checkOut,
    guests: String(stay.guests),
  });
  return `/book/${stay.listingId}?${query}`;
}

/** Trang xác minh danh tính, mang theo kỳ ở đang đặt dở để duyệt xong quay lại đúng trang đặt */
export function identityVerificationPath(stay?: ResumeStay | null): string {
  if (!stay) {
    return '/account/identity-verification';
  }
  const query = new URLSearchParams({
    listingId: stay.listingId,
    checkIn: stay.checkIn,
    checkOut: stay.checkOut,
    guests: String(stay.guests),
  });
  return `/account/identity-verification?${query}`;
}

export const identitySubmitSchema = z
  .object({
    documentType: z.enum(IDENTITY_DOCUMENT_TYPES, { error: M.required }),
    frontImageKey: z.string().min(1, { error: M.required }).max(256),
    backImageKey: z.string().min(1).max(256).nullable(),
    selfieImageKey: z.string().min(1, { error: M.required }).max(256),
    /** Họ tên đầy đủ đúng như trên giấy tờ */
    legalFullName: z
      .string()
      .trim()
      .min(1, { error: M.required })
      .max(LEGAL_NAME_MAX_LENGTH, { error: M.tooLong }),
    dateOfBirth: dateField.refine((value) => ageOn(value, todayInVietnam()) >= IDENTITY_MIN_AGE, {
      error: M.tooYoung,
    }),
    resumeStay: resumeStaySchema.nullable().optional(),
  })
  .refine((data) => !identityDocumentNeedsBack(data.documentType) || data.backImageKey !== null, {
    path: ['backImageKey'],
    error: M.backImageRequired,
  });
export type IdentitySubmitInput = z.infer<typeof identitySubmitSchema>;

/** Trạng thái xác minh của người đang đăng nhập. NONE: chưa gửi hồ sơ nào. */
export interface MyIdentityVerification {
  status: IdentityVerificationStatus | 'NONE';
  /** Đã xác minh (có thể từ một hồ sơ cũ, kể cả khi hồ sơ mới nhất đang chờ) */
  verified: boolean;
  documentType: IdentityDocumentType | null;
  rejectionReason: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
}

// Admin (A8)

export const adminIdentityQuerySchema = paginationQuerySchema.extend({
  /** Mặc định: hàng chờ duyệt, hồ sơ gửi trước xếp trước */
  status: z.enum(IDENTITY_STATUSES).default('PENDING'),
});
export type AdminIdentityQuery = z.infer<typeof adminIdentityQuerySchema>;

export interface IdentityUserDto {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
}

export interface AdminIdentityListItem {
  id: string;
  status: IdentityVerificationStatus;
  documentType: IdentityDocumentType;
  user: IdentityUserDto;
  submittedAt: string;
  reviewedAt: string | null;
}

export interface AdminIdentityDetail extends AdminIdentityListItem {
  legalFullName: string;
  dateOfBirth: string;
  rejectionReason: string | null;
  reviewer: { id: string; firstName: string; lastName: string } | null;
  /** URL xem ảnh, hết hạn lúc `imagesExpireAt`. Mỗi lần lấy chi tiết đều được ghi log. */
  images: { front: string; back: string | null; selfie: string };
  imagesExpireAt: string;
  /** Các hồ sơ khác của cùng user, mới nhất trước */
  otherSubmissions: {
    id: string;
    status: IdentityVerificationStatus;
    submittedAt: string;
    rejectionReason: string | null;
  }[];
}

export const rejectIdentitySchema = z.object({
  reason: z.string().trim().min(1, { error: M.required }).max(1000, { error: M.tooLong }),
});
export type RejectIdentityInput = z.infer<typeof rejectIdentitySchema>;

/** Số liệu cho trang tổng quan của admin */
export interface AdminOverview {
  users: number;
  pendingListings: number;
  publishedListings: number;
  pendingIdentityVerifications: number;
}
