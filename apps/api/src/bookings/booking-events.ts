import { Injectable } from '@nestjs/common';
import type { BookingNotificationData, BookingNotificationType, SystemMessageEvent } from '@beeana/shared';
import type { Notification, Prisma } from '../generated/prisma/client.js';
import { ConversationsService, type PostedMessage } from '../messaging/conversations.service.js';
import type { SystemMessageBooking, SystemMessageExtra } from '../messaging/system-messages.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { bookingEvents, type NotifiableBooking } from './booking-notifications.js';

type Tx = Prisma.TransactionClient;

/** Việc cần làm sau khi transaction đổi trạng thái booking commit */
export interface BookingEffects {
  notifications: Notification[];
  messages: PostedMessage[];
}

export function noEffects(): BookingEffects {
  return { notifications: [], messages: [] };
}

export function mergeEffects(...all: BookingEffects[]): BookingEffects {
  return {
    notifications: all.flatMap((effects) => effects.notifications),
    messages: all.flatMap((effects) => effects.messages),
  };
}

/** Mỗi sự kiện booking: loại thông báo, ai nhận, và chi tiết thêm của thông báo */
const EVENTS: Record<
  SystemMessageEvent,
  {
    type: BookingNotificationType;
    audiences: readonly ('guest' | 'host')[];
    notice?: Partial<BookingNotificationData>;
  }
> = {
  BOOKING_REQUESTED: { type: 'BOOKING_REQUEST_RECEIVED', audiences: ['host'] },
  BOOKING_CONFIRMED: { type: 'BOOKING_CONFIRMED', audiences: ['guest', 'host'] },
  REQUEST_ACCEPTED: { type: 'BOOKING_REQUEST_ACCEPTED', audiences: ['guest'] },
  REQUEST_DECLINED: { type: 'BOOKING_REQUEST_DECLINED', audiences: ['guest'] },
  REQUEST_EXPIRED: { type: 'BOOKING_REQUEST_EXPIRED', audiences: ['guest', 'host'] },
  REQUEST_WITHDRAWN: {
    type: 'BOOKING_CANCELLED',
    audiences: ['guest', 'host'],
    notice: { cancelledBy: 'guest', withdrawn: true },
  },
  CANCELLED_BY_GUEST: {
    type: 'BOOKING_CANCELLED',
    audiences: ['guest', 'host'],
    notice: { cancelledBy: 'guest' },
  },
  CANCELLED_BY_HOST: {
    type: 'BOOKING_CANCELLED',
    audiences: ['guest', 'host'],
    notice: { cancelledBy: 'host' },
  },
};

/**
 * Một sự kiện booking đã qua bước thanh toán: thông báo (trong app, email) cho các bên và tin
 * nhắn hệ thống trong hội thoại giữa khách và host, cùng transaction với thay đổi trạng thái.
 * Gọi publish() với kết quả sau khi transaction commit.
 */
@Injectable()
export class BookingEvents {
  constructor(
    private readonly notifications: NotificationsService,
    private readonly conversations: ConversationsService,
  ) {}

  async record(
    tx: Tx,
    booking: NotifiableBooking & SystemMessageBooking,
    event: SystemMessageEvent,
    extra: SystemMessageExtra = {},
  ): Promise<BookingEffects> {
    const { type, audiences, notice } = EVENTS[event];
    const notifications = await this.notifications.create(
      tx,
      bookingEvents(booking, type, audiences, { ...extra, ...notice }),
    );
    const messages = await this.conversations.postBookingEvent(tx, booking, event, extra);
    return { notifications, messages };
  }

  publish(effects: BookingEffects): Promise<void> {
    return this.conversations.publish({ ...effects, notificationsReadBy: [] });
  }
}
