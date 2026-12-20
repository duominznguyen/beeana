import { z } from 'zod';
import type { ResumeStay } from './identity.js';
import { paginationQuerySchema } from './pagination.js';

/*
 * Thông báo trong app (C4), song song với email. Mỗi thông báo lưu `type` và `data`;
 * web dựng câu chữ và link theo `type`, nên đổi lời văn không cần sửa dữ liệu cũ.
 */

export const NOTIFICATION_TYPES = [
  'BOOKING_CONFIRMED',
  'BOOKING_REQUEST_RECEIVED',
  'BOOKING_REQUEST_ACCEPTED',
  'BOOKING_REQUEST_DECLINED',
  'BOOKING_REQUEST_EXPIRED',
  'BOOKING_CANCELLED',
  'NEW_MESSAGE',
  'LISTING_APPROVED',
  'LISTING_REJECTED',
  'LISTING_PUBLISHED',
  'LISTING_SUSPENDED',
  'IDENTITY_VERIFIED',
  'IDENTITY_REJECTED',
  'REVIEW_REMINDER',
  'REVIEW_PUBLISHED',
  'PAYOUT_PAID',
  'SUPERHOST_GRANTED',
  'SUPERHOST_REVOKED',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const BOOKING_NOTIFICATION_TYPES = [
  'BOOKING_CONFIRMED',
  'BOOKING_REQUEST_RECEIVED',
  'BOOKING_REQUEST_ACCEPTED',
  'BOOKING_REQUEST_DECLINED',
  'BOOKING_REQUEST_EXPIRED',
  'BOOKING_CANCELLED',
] as const satisfies readonly NotificationType[];
export type BookingNotificationType = (typeof BOOKING_NOTIFICATION_TYPES)[number];

export const LISTING_NOTIFICATION_TYPES = [
  'LISTING_APPROVED',
  'LISTING_REJECTED',
  'LISTING_PUBLISHED',
  'LISTING_SUSPENDED',
] as const satisfies readonly NotificationType[];
export type ListingNotificationType = (typeof LISTING_NOTIFICATION_TYPES)[number];

export interface BookingNotificationData {
  /** Người nhận là khách hay host của booking: quyết định link (Chuyến đi hay trang đặt phòng của host) */
  audience: 'guest' | 'host';
  bookingId: string;
  code: string;
  listingTitle: string;
  checkIn: string;
  checkOut: string;
  /** Tên của bên kia (host khi gửi cho khách, khách khi gửi cho host) */
  counterpartName: string;
  /** Ai hủy (BOOKING_CANCELLED) */
  cancelledBy?: 'guest' | 'host';
  currency?: string;
  /** Số tiền hoàn cho khách (BOOKING_CANCELLED) */
  refundAmount?: number;
  /** Hạn host trả lời (BOOKING_REQUEST_RECEIVED) */
  expiresAt?: string;
  reason?: string | null;
}

export interface IdentityNotificationData {
  /** Lý do từ chối (IDENTITY_REJECTED) */
  reason?: string | null;
  /** Kỳ ở khách đang đặt dở khi gửi hồ sơ: link quay lại trang đặt phòng */
  resume?: (ResumeStay & { listingTitle: string }) | null;
  /** Số listing được xuất bản ngay khi duyệt (host đã có listing chờ xác minh) */
  publishedListings?: number;
}

export interface ListingNotificationData {
  listingId: string;
  listingTitle: string;
  /** Lý do từ chối hoặc ẩn */
  reason?: string | null;
}

interface NotificationBase {
  id: string;
  readAt: string | null;
  createdAt: string;
}

export type NotificationDto = NotificationBase &
  (
    | { type: BookingNotificationType; data: BookingNotificationData }
    | { type: 'IDENTITY_VERIFIED' | 'IDENTITY_REJECTED'; data: IdentityNotificationData }
    | { type: ListingNotificationType; data: ListingNotificationData }
    | {
        type: Exclude<
          NotificationType,
          BookingNotificationType | ListingNotificationType | 'IDENTITY_VERIFIED' | 'IDENTITY_REJECTED'
        >;
        data: Record<string, unknown>;
      }
  );

export const notificationsQuerySchema = paginationQuerySchema.extend({
  unread: z.stringbool().optional(),
});
export type NotificationsQuery = z.infer<typeof notificationsQuerySchema>;

export interface UnreadNotificationCount {
  count: number;
}
