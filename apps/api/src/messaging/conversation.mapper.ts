import { Injectable } from '@nestjs/common';
import {
  toDay,
  type ConversationBooking,
  type ConversationDetail,
  type ConversationListItem,
  type ConversationRole,
  type MessageDto,
  type SystemMessageData,
} from '@beeana/shared';
import { BookingMapper, profileSelect } from '../bookings/booking.mapper.js';
import type { Message, Prisma } from '../generated/prisma/client.js';
import type { InboxRow } from './inbox-query.js';

/** Người hai bên và listing của các hội thoại trong một trang hộp thư */
export const conversationPartiesSelect = {
  id: true,
  listing: {
    select: {
      id: true,
      title: true,
      status: true,
      host: { select: { status: true } },
      photos: { orderBy: { position: 'asc' }, take: 1, select: { objectKey: true } },
    },
  },
  guest: { select: profileSelect },
  host: { select: profileSelect },
} satisfies Prisma.ConversationSelect;

export type ConversationParties = Prisma.ConversationGetPayload<{ select: typeof conversationPartiesSelect }>;

type MessageRow = Pick<
  Message,
  'id' | 'conversationId' | 'type' | 'senderId' | 'body' | 'data' | 'bookingId' | 'hiddenAt'
> & {
  createdAt: Date;
};

@Injectable()
export class ConversationMapper {
  constructor(private readonly bookings: BookingMapper) {}

  /** Tin bị admin ẩn (A7) không lộ nội dung cho người trong hội thoại */
  message(row: MessageRow, conversation: { guestId: string; hostId: string }): MessageDto {
    const hidden = row.hiddenAt !== null;
    const base = {
      id: row.id,
      conversationId: row.conversationId,
      body: hidden ? '' : row.body,
      hidden,
      bookingId: row.bookingId,
      createdAt: row.createdAt.toISOString(),
    };
    if (row.type === 'SYSTEM') {
      return { ...base, type: 'SYSTEM', sender: null, data: row.data as unknown as SystemMessageData };
    }
    const sender =
      row.senderId === conversation.guestId ? 'guest' : row.senderId === conversation.hostId ? 'host' : null;
    return { ...base, type: 'USER', sender, data: null };
  }

  listItem(row: InboxRow, role: ConversationRole, parties: ConversationParties): ConversationListItem {
    const counterpart = role === 'host' ? parties.guest : parties.host;
    return {
      id: row.id,
      role,
      counterpart: {
        id: counterpart.id,
        firstName: counterpart.firstName,
        avatarUrl: this.bookings.url(counterpart.avatarKey),
      },
      listing: this.listing(parties),
      lastMessage: this.lastMessage(row),
      unread: row.unread,
      stage: row.stage,
      booking: this.booking(row),
    };
  }

  detail(row: InboxRow, role: ConversationRole, parties: ConversationParties): ConversationDetail {
    return {
      id: row.id,
      role,
      counterpart: this.bookings.profile(role === 'host' ? parties.guest : parties.host),
      listing: {
        ...this.listing(parties),
        published: parties.listing.status === 'PUBLISHED' && parties.listing.host.status === 'ACTIVE',
      },
      stage: row.stage,
      booking: this.booking(row),
      counterpartLastReadAt: row.counterpartLastReadAt?.toISOString() ?? null,
    };
  }

  private listing(parties: ConversationParties) {
    return {
      id: parties.listing.id,
      title: parties.listing.title ?? '',
      coverPhotoUrl: this.bookings.coverUrl(parties.listing),
    };
  }

  private booking(row: InboxRow): ConversationBooking | null {
    if (!row.bookingId) {
      return null;
    }
    return {
      id: row.bookingId,
      code: row.bookingCode!,
      status: row.bookingStatus!,
      checkIn: toDay(row.bookingCheckIn!),
      checkOut: toDay(row.bookingCheckOut!),
      guestCount: row.bookingGuestCount!,
    };
  }

  /** Mọi hội thoại đều được tạo cùng tin đầu tiên, nên luôn có tin cuối */
  private lastMessage(row: InboxRow): MessageDto {
    return this.message(
      {
        id: row.messageId!,
        conversationId: row.id,
        type: row.messageType!,
        senderId: row.messageSenderId,
        body: row.messageBody ?? '',
        data: row.messageData as Message['data'],
        bookingId: row.messageBookingId,
        createdAt: row.messageCreatedAt!,
        hiddenAt: row.messageHiddenAt,
      },
      row,
    );
  }
}
