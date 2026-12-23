import type { ConversationRole, MessageDto } from './messages.js';

/*
 * Sự kiện realtime (socket.io) server đẩy tới trình duyệt. Socket chỉ nhận, không gửi:
 * mọi thao tác ghi đi qua REST. Mỗi socket nhận sự kiện của chính người dùng đã đăng nhập.
 */

/** Đường dẫn socket.io trên API; trình duyệt đi qua `/api` của web (`/api/socket.io`) */
export const REALTIME_PATH = '/socket.io';

export interface MessageCreatedEvent {
  conversationId: string;
  /** Vai của người nhận sự kiện trong hội thoại (hộp thư khách hay hộp thư host) */
  role: ConversationRole;
  message: MessageDto;
}

/** Tin nhắn đổi nội dung hiển thị (admin ẩn hoặc hiện lại) */
export type MessageUpdatedEvent = MessageCreatedEvent;

export interface ConversationReadEvent {
  conversationId: string;
  /** Ai vừa đọc */
  reader: ConversationRole;
  lastReadAt: string;
}

export interface ServerToClientEvents {
  'message.created': (event: MessageCreatedEvent) => void;
  'message.updated': (event: MessageUpdatedEvent) => void;
  'conversation.read': (event: ConversationReadEvent) => void;
  /** Có thông báo mới hoặc thông báo vừa được đọc: tải lại số chưa đọc */
  'notifications.changed': () => void;
}

export type RealtimeEvent = keyof ServerToClientEvents;
