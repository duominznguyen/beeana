import { z } from 'zod';
import { bookingPath } from './bookings.js';
import { checkoutPath, identityVerificationPath, type ResumeStay } from './identity.js';
import { conversationPath } from './messages.js';
import { paginationQuerySchema } from './pagination.js';
import { reviewPath } from './reviews.js';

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
  /** Khách rút yêu cầu khi host chưa trả lời: tiền mới chỉ giữ, nay được nhả toàn bộ */
  withdrawn?: boolean;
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

/** Tin nhắn mới (NEW_MESSAGE): mỗi hội thoại chỉ có một thông báo cho chuỗi tin chưa đọc */
export interface MessageNotificationData {
  /** Người nhận là khách hay host của hội thoại: quyết định link tới hộp thư nào */
  audience: 'guest' | 'host';
  conversationId: string;
  listingTitle: string;
  /** Tên người gửi tin mới nhất */
  senderName: string;
  /** Đoạn trích tin mới nhất */
  preview: string;
  /** Số tin chưa đọc gộp trong thông báo */
  count: number;
}

/** Đánh giá: nhắc viết (REVIEW_REMINDER) hoặc báo đã công bố (REVIEW_PUBLISHED) */
export interface ReviewNotificationData {
  /** Người nhận là khách hay host của chuyến đi */
  audience: 'guest' | 'host';
  bookingId: string;
  code: string;
  listingTitle: string;
  checkIn: string;
  checkOut: string;
  /** Tên của bên kia */
  counterpartName: string;
  /** Hạn viết đánh giá (REVIEW_REMINDER) */
  deadline?: string;
  /** Vì sao nhắc: chuyến vừa kết thúc, sắp hết hạn, hay bên kia vừa đánh giá mình */
  reason?: 'COMPLETED' | 'FINAL' | 'COUNTERPART';
}

/** Đã chi payout giả lập cho host */
export interface PayoutNotificationData {
  payoutId: string;
  bookingId: string;
  code: string;
  listingTitle: string;
  amount: number;
  currency: string;
  bankName: string | null;
  accountLast4: string | null;
}

/** Kết quả xét Superhost của một kỳ */
export interface SuperhostNotificationData {
  periodEnd: string;
  ratingAvg: number | null;
  completedStays: number;
  cancellationRate: number;
  responseRate: number | null;
}

interface NotificationBase {
  id: string;
  readAt: string | null;
  createdAt: string;
}

/** Loại và dữ liệu của một thông báo; `data` có kiểu theo `type` */
export type NotificationContent =
  | { type: BookingNotificationType; data: BookingNotificationData }
  | { type: 'IDENTITY_VERIFIED' | 'IDENTITY_REJECTED'; data: IdentityNotificationData }
  | { type: ListingNotificationType; data: ListingNotificationData }
  | { type: 'NEW_MESSAGE'; data: MessageNotificationData }
  | { type: 'REVIEW_REMINDER' | 'REVIEW_PUBLISHED'; data: ReviewNotificationData }
  | { type: 'PAYOUT_PAID'; data: PayoutNotificationData }
  | { type: 'SUPERHOST_GRANTED' | 'SUPERHOST_REVOKED'; data: SuperhostNotificationData };

export type NotificationDto = NotificationBase & NotificationContent;

export const notificationsQuerySchema = paginationQuerySchema.extend({
  unread: z.stringbool().optional(),
});
export type NotificationsQuery = z.infer<typeof notificationsQuerySchema>;

export interface UnreadNotificationCount {
  count: number;
}

/**
 * Trang mà thông báo dẫn tới (chưa có tiền tố ngôn ngữ). Web dùng cho link trong app,
 * API dùng cho nút trong email, nên hai nơi luôn dẫn về cùng một chỗ.
 */
export function notificationPath(notification: NotificationContent): string {
  switch (notification.type) {
    case 'BOOKING_CONFIRMED':
    case 'BOOKING_REQUEST_RECEIVED':
    case 'BOOKING_REQUEST_ACCEPTED':
    case 'BOOKING_REQUEST_DECLINED':
    case 'BOOKING_REQUEST_EXPIRED':
    case 'BOOKING_CANCELLED':
      return bookingPath(notification.data.audience, notification.data.bookingId);
    case 'NEW_MESSAGE':
      return conversationPath(notification.data.audience, notification.data.conversationId);
    case 'IDENTITY_VERIFIED': {
      const { resume, publishedListings } = notification.data;
      if (resume) {
        return checkoutPath(resume);
      }
      return publishedListings ? '/host/listings' : identityVerificationPath();
    }
    case 'IDENTITY_REJECTED':
      return identityVerificationPath(notification.data.resume);
    case 'LISTING_APPROVED':
      // Đã duyệt nhưng host chưa xác minh danh tính nên chưa công khai
      return identityVerificationPath();
    case 'LISTING_PUBLISHED':
      return `/rooms/${notification.data.listingId}`;
    case 'LISTING_REJECTED':
      return `/host/listings/${notification.data.listingId}/edit/review`;
    case 'LISTING_SUSPENDED':
      return '/host/listings';
    case 'REVIEW_REMINDER':
      return reviewPath(notification.data.audience, notification.data.bookingId);
    case 'REVIEW_PUBLISHED':
      // Trang chuyến đi / đặt phòng hiện cả hai bài sau khi công bố
      return bookingPath(notification.data.audience, notification.data.bookingId);
    case 'PAYOUT_PAID':
      return '/host/earnings';
    case 'SUPERHOST_GRANTED':
    case 'SUPERHOST_REVOKED':
      return '/host';
    default:
      return '/notifications';
  }
}
