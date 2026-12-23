import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import {
  ErrorCode,
  todayInVietnam,
  type ConversationDetail,
  type ConversationListItem,
  type ConversationLookup,
  type ConversationsQuery,
  type MessageDto,
  type MessagesQuery,
  type Paginated,
  type StartConversationInput,
  type StartedConversation,
  type SystemMessageEvent,
  type UnreadConversationCount,
} from '@beeana/shared';
import type { AuthUser } from '../auth/auth-user.js';
import { AppException } from '../common/errors/app.exception.js';
import type { Message, Notification, Prisma } from '../generated/prisma/client.js';
import { PUBLIC_LISTING_WHERE } from '../listings/public-listing.mapper.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { SettingsService } from '../settings/settings.service.js';
import {
  hasUnread,
  lockConversation,
  otherRole,
  participantId,
  roleIn,
  upsertConversation,
  type ConversationContext,
} from './conversation-records.js';
import {
  ConversationMapper,
  conversationPartiesSelect,
  type ConversationParties,
} from './conversation.mapper.js';
import { answerBookingRequest, answerInquiry, openBookingRequest, openInquiry } from './host-responses.js';
import { queryInbox } from './inbox-query.js';
import { messagePreview } from './message-notifications.js';
import {
  systemMessageBody,
  systemMessageData,
  type SystemMessageBooking,
  type SystemMessageExtra,
} from './system-messages.js';

type Tx = Prisma.TransactionClient;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Tin vừa ghi trong transaction, được đẩy realtime tới hai bên sau khi commit */
export interface PostedMessage {
  message: Message;
  conversation: { id: string; guestId: string; hostId: string };
}

/** Việc cần làm sau khi transaction ghi tin nhắn commit */
export interface MessagingEffects {
  messages: PostedMessage[];
  notifications: Notification[];
  /** Người dùng vừa có thông báo được đánh dấu đọc (tab khác cập nhật chuông) */
  notificationsReadBy: string[];
}

/**
 * Hội thoại giữa khách và host về một listing (G7, H5).
 *
 * Ghi trong transaction có khóa dòng hội thoại, rồi sau khi commit mới đẩy sự kiện realtime và gửi
 * thông báo (người nhận tải lại qua REST nên dữ liệu phải có trước sự kiện).
 */
@Injectable()
export class ConversationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
    private readonly settings: SettingsService,
    private readonly mapper: ConversationMapper,
  ) {}

  /** Khách nhắn host về một listing công khai: tạo hội thoại nếu chưa có, hoặc nhắn tiếp hội thoại cũ */
  async start(user: AuthUser, input: StartConversationInput): Promise<StartedConversation> {
    assertEmailVerified(user);
    const listing = await this.prisma.listing.findFirst({
      where: { id: input.listingId, ...PUBLIC_LISTING_WHERE },
      select: { hostId: true },
    });
    if (!listing) {
      throw new NotFoundException();
    }
    if (listing.hostId === user.id) {
      throw new AppException(
        ErrorCode.MESSAGE_OWN_LISTING,
        'You cannot message your own listing',
        HttpStatus.FORBIDDEN,
      );
    }
    const emailDelay = await this.settings.get('message.emailDelayMinutes');
    const effects = await this.prisma.$transaction(async (tx) => {
      const conversation = await upsertConversation(
        tx,
        { listingId: input.listingId, guestId: user.id, hostId: listing.hostId },
        new Date(),
      );
      return this.postUserMessage(tx, conversation, user.id, input.body, emailDelay);
    });
    await this.publish(effects);
    const [posted] = effects.messages;
    return {
      conversationId: posted.conversation.id,
      message: this.mapper.message(posted.message, posted.conversation),
    };
  }

  /** Gửi tin trong hội thoại của mình. Listing đã ẩn thì vẫn nhắn tiếp được. */
  async send(user: AuthUser, conversationId: string, body: string): Promise<MessageDto> {
    assertEmailVerified(user);
    const emailDelay = await this.settings.get('message.emailDelayMinutes');
    const effects = await this.prisma.$transaction(async (tx) => {
      const conversation = await lockConversation(tx, conversationId, user.id);
      if (!conversation) {
        throw new NotFoundException();
      }
      return this.postUserMessage(tx, conversation, user.id, body, emailDelay);
    });
    await this.publish(effects);
    const [posted] = effects.messages;
    return this.mapper.message(posted.message, posted.conversation);
  }

  /** Người dùng đã xem hội thoại tới tin mới nhất */
  async read(userId: string, conversationId: string): Promise<void> {
    const result = await this.prisma.$transaction(async (tx) => {
      const conversation = await lockConversation(tx, conversationId, userId);
      if (!conversation) {
        throw new NotFoundException();
      }
      const role = roleIn(conversation, userId);
      const lastReadAt = role === 'host' ? conversation.hostLastReadAt : conversation.guestLastReadAt;
      if (lastReadAt && lastReadAt >= conversation.lastMessageAt) {
        return null;
      }
      const at = new Date();
      await tx.conversation.update({
        where: { id: conversationId },
        data: role === 'host' ? { hostLastReadAt: at } : { guestLastReadAt: at },
      });
      const marked = await this.notifications.markConversationRead(tx, userId, conversationId);
      return { conversation, role, at, marked };
    });
    if (!result) {
      return;
    }
    const { conversation, role, at, marked } = result;
    this.realtime.toUsers([conversation.guestId, conversation.hostId], 'conversation.read', {
      conversationId,
      reader: role,
      lastReadAt: at.toISOString(),
    });
    if (marked > 0) {
      this.realtime.toUsers([userId], 'notifications.changed');
    }
  }

  /** Hộp thư của khách hoặc của host, hội thoại có tin mới nhất trước */
  async list(userId: string, query: ConversationsQuery): Promise<Paginated<ConversationListItem>> {
    const rows = await queryInbox(this.prisma, {
      userId,
      role: query.role,
      today: todayInVietnam(),
      filter: query.filter,
      listingId: query.listingId,
      after: decodeCursor(query.cursor),
      limit: query.limit + 1,
    });
    const page = rows.slice(0, query.limit);
    const parties = await this.parties(page.map((row) => row.id));
    return {
      items: page.map((row) => this.mapper.listItem(row, query.role, parties.get(row.id)!)),
      nextCursor: rows.length > query.limit ? encodeCursor(page.at(-1)!) : null,
    };
  }

  async detail(userId: string, conversationId: string): Promise<ConversationDetail> {
    const conversation = await this.findOwn(userId, conversationId);
    const role = roleIn(conversation, userId);
    const [row] = await queryInbox(this.prisma, {
      userId,
      role,
      today: todayInVietnam(),
      conversationId,
      limit: 1,
    });
    const parties = await this.parties([conversationId]);
    return this.mapper.detail(row, role, parties.get(conversationId)!);
  }

  /** Tin nhắn mới nhất trước; cursor là id của tin cũ nhất đã tải */
  async messages(
    userId: string,
    conversationId: string,
    query: MessagesQuery,
  ): Promise<Paginated<MessageDto>> {
    const conversation = await this.findOwn(userId, conversationId);
    if (query.cursor && !UUID.test(query.cursor)) {
      throw new AppException(ErrorCode.BAD_REQUEST, 'Invalid cursor');
    }
    const rows = await this.prisma.message.findMany({
      where: { conversationId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
      ...(query.cursor && { cursor: { id: query.cursor }, skip: 1 }),
    });
    const items = rows.slice(0, query.limit);
    return {
      items: items.map((row) => this.mapper.message(row, conversation)),
      nextCursor: rows.length > query.limit ? items.at(-1)!.id : null,
    };
  }

  /** Số hội thoại có tin chưa đọc, ở vai khách và vai host */
  async unreadCount(userId: string): Promise<UnreadConversationCount> {
    const [row] = await this.prisma.$queryRaw<UnreadConversationCount[]>`
      SELECT
        count(*) FILTER (
          WHERE "guestId" = ${userId}::uuid
            AND "lastHostMessageAt" > COALESCE("guestLastReadAt", '-infinity')
        )::int AS "guest",
        count(*) FILTER (
          WHERE "hostId" = ${userId}::uuid
            AND "lastGuestMessageAt" > COALESCE("hostLastReadAt", '-infinity')
        )::int AS "host"
      FROM "Conversation"
      WHERE "guestId" = ${userId}::uuid OR "hostId" = ${userId}::uuid`;
    return row ?? { guest: 0, host: 0 };
  }

  /** Hội thoại của khách về một listing (nút "Nhắn tin cho chủ nhà" ở trang listing) */
  async lookup(guestId: string, listingId: string): Promise<ConversationLookup> {
    return { id: await this.conversationIdFor(listingId, guestId) };
  }

  async conversationIdFor(listingId: string, guestId: string): Promise<string | null> {
    const row = await this.prisma.conversation.findUnique({
      where: { listingId_guestId: { listingId, guestId } },
      select: { id: true },
    });
    return row?.id ?? null;
  }

  /**
   * Ghi sự kiện booking vào hội thoại giữa khách và host (trong transaction đang khóa booking):
   * tin hệ thống, và khi khách vừa đặt thì cả lời nhắn khách gửi kèm (để host trả lời ngay trong
   * hội thoại). Không tạo thông báo tin nhắn: thông báo đặt phòng đã báo cho người nhận.
   */
  async postBookingEvent(
    tx: Tx,
    booking: SystemMessageBooking,
    event: SystemMessageEvent,
    extra: SystemMessageExtra = {},
  ): Promise<PostedMessage[]> {
    const conversation = await upsertConversation(
      tx,
      { listingId: booking.listingId, guestId: booking.guestId, hostId: booking.hostId },
      new Date(),
    );
    const at = new Date();
    const posted: PostedMessage[] = [];
    const submitted = event === 'BOOKING_REQUESTED' || event === 'BOOKING_CONFIRMED';
    if (submitted && booking.guestMessage) {
      const message = await tx.message.create({
        data: {
          conversationId: conversation.id,
          senderId: booking.guestId,
          type: 'USER',
          body: booking.guestMessage,
          bookingId: booking.id,
          createdAt: at,
        },
      });
      posted.push({ message, conversation });
      await tx.conversation.update({
        where: { id: conversation.id },
        data: { lastGuestMessageAt: at, guestLastReadAt: at },
      });
    }
    // Sau lời nhắn của khách 1 ms để thứ tự hiển thị luôn rõ ràng
    const systemAt = new Date(at.getTime() + 1);
    const data = systemMessageData(booking, event, extra);
    const message = await tx.message.create({
      data: {
        conversationId: conversation.id,
        type: 'SYSTEM',
        body: systemMessageBody(data),
        data: data as unknown as Prisma.InputJsonObject,
        bookingId: booking.id,
        createdAt: systemAt,
      },
    });
    posted.push({ message, conversation });
    await tx.conversation.update({ where: { id: conversation.id }, data: { lastMessageAt: systemAt } });

    if (event === 'BOOKING_REQUESTED') {
      await openBookingRequest(tx, conversation, booking.id, at);
    } else if (event === 'REQUEST_ACCEPTED' || event === 'REQUEST_DECLINED') {
      await answerBookingRequest(tx, conversation.id, booking.id, at);
    }
    return posted;
  }

  /** Báo hai bên một tin vừa đổi cách hiển thị (admin ẩn hoặc hiện lại, A7). Gọi sau khi đã commit. */
  async announceUpdated(messageId: string): Promise<void> {
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
      include: { conversation: { select: { id: true, guestId: true, hostId: true } } },
    });
    if (!message) {
      return;
    }
    const { conversation } = message;
    const dto = this.mapper.message(message, conversation);
    this.realtime.toUsers([conversation.guestId], 'message.updated', {
      conversationId: conversation.id,
      role: 'guest',
      message: dto,
    });
    this.realtime.toUsers([conversation.hostId], 'message.updated', {
      conversationId: conversation.id,
      role: 'host',
      message: dto,
    });
  }

  /** Đẩy tin vừa ghi tới hai bên và gửi thông báo. Chỉ gọi sau khi transaction đã commit. */
  async publish(effects: MessagingEffects): Promise<void> {
    for (const { message, conversation } of effects.messages) {
      const dto = this.mapper.message(message, conversation);
      this.realtime.toUsers([conversation.guestId], 'message.created', {
        conversationId: conversation.id,
        role: 'guest',
        message: dto,
      });
      this.realtime.toUsers([conversation.hostId], 'message.created', {
        conversationId: conversation.id,
        role: 'host',
        message: dto,
      });
    }
    if (effects.notificationsReadBy.length > 0) {
      this.realtime.toUsers(effects.notificationsReadBy, 'notifications.changed');
    }
    await this.notifications.dispatch(effects.notifications);
  }

  /**
   * Ghi một tin USER (trong transaction đang khóa hội thoại): cập nhật mốc tin mới nhất, người gửi
   * coi như đã đọc hết, ghi nhận lượt chờ host trả lời và thông báo cho người nhận.
   */
  private async postUserMessage(
    tx: Tx,
    conversation: ConversationContext,
    senderId: string,
    body: string,
    emailDelayMinutes: number,
  ): Promise<MessagingEffects> {
    const role = roleIn(conversation, senderId);
    const recipientRole = otherRole(role);
    const at = new Date();
    const wasUnread = hasUnread(conversation, recipientRole);
    const message = await tx.message.create({
      data: { conversationId: conversation.id, senderId, type: 'USER', body, createdAt: at },
    });
    await tx.conversation.update({
      where: { id: conversation.id },
      data:
        role === 'host'
          ? { lastMessageAt: at, lastHostMessageAt: at, hostLastReadAt: at }
          : { lastMessageAt: at, lastGuestMessageAt: at, guestLastReadAt: at },
    });
    if (role === 'host') {
      await answerInquiry(tx, conversation.id, at);
    } else {
      await openInquiry(tx, conversation, at);
    }
    const readOwn = await this.notifications.markConversationRead(tx, senderId, conversation.id);

    const notifications: Notification[] = [];
    // Người bị khóa tài khoản vẫn có tin trong hội thoại nhưng không nhận thông báo, email
    if (conversation[recipientRole].status === 'ACTIVE') {
      notifications.push(
        await this.notifications.recordMessage(tx, {
          userId: participantId(conversation, recipientRole),
          wasUnread,
          emailDueAt: new Date(at.getTime() + emailDelayMinutes * 60_000),
          data: {
            audience: recipientRole,
            conversationId: conversation.id,
            listingTitle: conversation.listing.title ?? '',
            senderName: conversation[role].firstName,
            preview: messagePreview(body),
          },
        }),
      );
    }
    return {
      messages: [{ message, conversation }],
      notifications,
      notificationsReadBy: readOwn > 0 ? [senderId] : [],
    };
  }

  /** Hội thoại mà người dùng là khách hoặc host; không thì 404 (không tiết lộ hội thoại có tồn tại) */
  private async findOwn(userId: string, conversationId: string) {
    const conversation = await this.prisma.conversation.findFirst({
      where: { id: conversationId, OR: [{ guestId: userId }, { hostId: userId }] },
      select: { guestId: true, hostId: true },
    });
    if (!conversation) {
      throw new NotFoundException();
    }
    return conversation;
  }

  private async parties(ids: string[]): Promise<Map<string, ConversationParties>> {
    if (ids.length === 0) {
      return new Map();
    }
    const rows = await this.prisma.conversation.findMany({
      where: { id: { in: ids } },
      select: conversationPartiesSelect,
    });
    return new Map(rows.map((row) => [row.id, row]));
  }
}

function assertEmailVerified(user: AuthUser): void {
  if (!user.emailVerified) {
    throw new AppException(
      ErrorCode.EMAIL_NOT_VERIFIED,
      'Verify your email before sending messages',
      HttpStatus.FORBIDDEN,
    );
  }
}

/** Cursor của hộp thư: mốc tin mới nhất và id của hội thoại cuối trang (base64url) */
function encodeCursor(row: { lastMessageAt: Date; id: string }): string {
  return Buffer.from(`${row.lastMessageAt.toISOString()}|${row.id}`).toString('base64url');
}

function decodeCursor(cursor: string | undefined): { lastMessageAt: Date; id: string } | undefined {
  if (!cursor) {
    return undefined;
  }
  const [at = '', id = ''] = Buffer.from(cursor, 'base64url').toString().split('|');
  const lastMessageAt = new Date(at);
  if (!UUID.test(id) || Number.isNaN(lastMessageAt.getTime())) {
    throw new AppException(ErrorCode.BAD_REQUEST, 'Invalid cursor');
  }
  return { lastMessageAt, id };
}
