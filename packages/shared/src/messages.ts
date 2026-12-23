import { z } from 'zod';
import type { BookingStatus } from './bookings.js';
import { paginationQuerySchema } from './pagination.js';
import type { PublicProfile } from './users.js';
import { ValidationMessage as M } from './validation.js';

/*
 * Nhắn tin (G7, H5). Mỗi hội thoại gồm một khách, một host và một listing, dùng chung trước và sau khi đặt.
 * Mọi thao tác ghi (gửi tin, đánh dấu đã đọc) đi qua REST; server đẩy sự kiện qua WebSocket (realtime.ts).
 */

export const MESSAGE_MAX_LENGTH = 2000;
/** Độ dài đoạn trích tin nhắn trong thông báo và email */
export const MESSAGE_PREVIEW_LENGTH = 140;

const messageBody = z
  .string()
  .trim()
  .normalize('NFC')
  .min(1, { error: M.required })
  .max(MESSAGE_MAX_LENGTH, { error: M.tooLong });

/** Người xem là khách hay host của hội thoại */
export const CONVERSATION_ROLES = ['guest', 'host'] as const;
export type ConversationRole = (typeof CONVERSATION_ROLES)[number];

/**
 * Giai đoạn của hội thoại, theo booking liên quan nhất giữa khách và listing: yêu cầu đang chờ,
 * rồi kỳ ở đã xác nhận còn hiệu lực gần nhất, rồi booking mới nhất. Chưa có booking nào là INQUIRY.
 */
export const CONVERSATION_STAGES = [
  'INQUIRY',
  'PENDING',
  'UPCOMING',
  'CURRENT',
  'PAST',
  'CANCELLED',
] as const;
export type ConversationStage = (typeof CONVERSATION_STAGES)[number];

/** Bộ lọc hộp thư: chưa đọc, hoặc theo giai đoạn */
export const INBOX_FILTERS = [
  'all',
  'unread',
  'inquiry',
  'pending',
  'upcoming',
  'current',
  'past',
  'cancelled',
] as const;
export type InboxFilter = (typeof INBOX_FILTERS)[number];

export const startConversationSchema = z.object({
  listingId: z.uuid(),
  body: messageBody,
});
export type StartConversationInput = z.infer<typeof startConversationSchema>;

export const sendMessageSchema = z.object({ body: messageBody });
export type SendMessageInput = z.infer<typeof sendMessageSchema>;

export const conversationLookupQuerySchema = z.object({ listingId: z.uuid() });
export type ConversationLookupQuery = z.infer<typeof conversationLookupQuerySchema>;

export const conversationsQuerySchema = paginationQuerySchema.extend({
  role: z.enum(CONVERSATION_ROLES).default('guest'),
  filter: z.enum(INBOX_FILTERS).default('all'),
  listingId: z.uuid().optional(),
});
export type ConversationsQuery = z.infer<typeof conversationsQuerySchema>;

/** Tin nhắn trong hội thoại, mới nhất trước; cursor là id của tin cũ nhất đã có */
export const messagesQuerySchema = paginationQuerySchema;
export type MessagesQuery = z.infer<typeof messagesQuerySchema>;

/** Sự kiện booking được ghi thành tin nhắn hệ thống trong hội thoại */
export const SYSTEM_MESSAGE_EVENTS = [
  'BOOKING_REQUESTED',
  'BOOKING_CONFIRMED',
  'REQUEST_ACCEPTED',
  'REQUEST_DECLINED',
  'REQUEST_EXPIRED',
  'REQUEST_WITHDRAWN',
  'CANCELLED_BY_GUEST',
  'CANCELLED_BY_HOST',
] as const;
export type SystemMessageEvent = (typeof SYSTEM_MESSAGE_EVENTS)[number];

/** Dữ liệu của tin hệ thống: web dựng câu theo người xem (khách hay host) */
export interface SystemMessageData {
  event: SystemMessageEvent;
  bookingId: string;
  code: string;
  checkIn: string;
  checkOut: string;
  guestCount: number;
  currency?: string;
  /** Số tiền hoàn cho khách (hủy) */
  refundAmount?: number;
  /** Hạn host trả lời (BOOKING_REQUESTED) */
  expiresAt?: string;
  /** Lý do từ chối hoặc hủy */
  reason?: string | null;
}

export type MessageType = 'USER' | 'SYSTEM';

interface MessageBase {
  id: string;
  conversationId: string;
  /** Rỗng khi tin bị admin ẩn */
  body: string;
  /** Admin ẩn tin này sau khi có báo cáo vi phạm (A7) */
  hidden: boolean;
  bookingId: string | null;
  createdAt: string;
}

/** `sender` là vai của người gửi; tin hệ thống không có người gửi và có `data` */
export type MessageDto = MessageBase &
  (
    | { type: 'USER'; sender: ConversationRole | null; data: null }
    | { type: 'SYSTEM'; sender: null; data: SystemMessageData }
  );

/** Booking liên quan nhất giữa khách và listing của hội thoại */
export interface ConversationBooking {
  id: string;
  code: string;
  status: BookingStatus;
  checkIn: string;
  checkOut: string;
  guestCount: number;
}

export interface ConversationListing {
  id: string;
  title: string;
  coverPhotoUrl: string | null;
}

export interface ConversationListItem {
  id: string;
  role: ConversationRole;
  counterpart: { id: string; firstName: string; avatarUrl: string | null };
  listing: ConversationListing;
  /** Tin cuối cùng (nội dung đã cắt ngắn) */
  lastMessage: MessageDto;
  /** Bên kia đã gửi tin mà mình chưa đọc */
  unread: boolean;
  stage: ConversationStage;
  booking: ConversationBooking | null;
}

export interface ConversationDetail {
  id: string;
  role: ConversationRole;
  counterpart: PublicProfile;
  /** `published`: listing còn công khai (đã ẩn thì vẫn nhắn tiếp được) */
  listing: ConversationListing & { published: boolean };
  stage: ConversationStage;
  booking: ConversationBooking | null;
  /** Lúc bên kia đọc lần cuối: tin của mình gửi trước mốc này hiện "Đã xem" */
  counterpartLastReadAt: string | null;
}

/** Số hội thoại có tin chưa đọc, theo vai */
export interface UnreadConversationCount {
  guest: number;
  host: number;
}

export interface StartedConversation {
  conversationId: string;
  message: MessageDto;
}

export interface ConversationLookup {
  id: string | null;
}

/** Trang hội thoại (chưa có tiền tố ngôn ngữ): hộp thư của khách hoặc của host */
export function conversationPath(role: ConversationRole, id: string): string {
  return role === 'host' ? `/host/inbox/${id}` : `/messages/${id}`;
}
