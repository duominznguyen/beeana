import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Mailer } from '@nestjs/mail';
import {
  ErrorCode,
  notificationPath,
  type MessageNotificationData,
  type NotificationContent,
  type NotificationDto,
  type NotificationsQuery,
  type Paginated,
  type UnreadNotificationCount,
} from '@beeana/shared';
import { AppException } from '../common/errors/app.exception.js';
import type { Env } from '../config/env.js';
import type { Notification, Prisma } from '../generated/prisma/client.js';
import { NoticeMail } from '../mail/notice.mail.js';
import { decideMessageNotification } from '../messaging/message-notifications.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { renderNotificationEmail } from './notification-emails.js';

type Tx = Prisma.TransactionClient;

/** Một thông báo cần gửi: người nhận và nội dung */
export type NotificationEvent = NotificationContent & { userId: string };

/** Một tin nhắn mới cho người nhận (xem recordMessage) */
export interface MessageNotificationInput {
  userId: string;
  data: Omit<MessageNotificationData, 'count'>;
  /** Người nhận đã có tin chưa đọc từ người gửi trước tin này */
  wasUnread: boolean;
  /** Hẹn gửi email nếu tin này bắt đầu một chuỗi chưa đọc mới */
  emailDueAt: Date;
}

/** Số email hoãn gửi mỗi lần job chạy */
const DEFERRED_EMAIL_BATCH = 100;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Thông báo trong app và email đi kèm (C4).
 *
 * Cách dùng: ghi thông báo bằng create() trong cùng transaction với thay đổi trạng thái (rollback
 * thì không còn thông báo nào), rồi gọi dispatch() với các dòng trả về sau khi transaction commit.
 * Gửi email lỗi chỉ ghi log: thông báo trong app vẫn còn, request không vì thế mà hỏng.
 * Người nhận đang mở web được báo qua WebSocket (`notifications.changed`) để chuông cập nhật ngay.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private readonly webOrigin: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailer: Mailer,
    private readonly realtime: RealtimeService,
    config: ConfigService<Env, true>,
  ) {
    this.webOrigin = config.get('WEB_ORIGIN', { infer: true }).replace(/\/$/, '');
  }

  async create(tx: Tx, events: NotificationEvent[]): Promise<Notification[]> {
    if (events.length === 0) {
      return [];
    }
    return tx.notification.createManyAndReturn({
      data: events.map(({ userId, type, data }) => ({
        userId,
        type,
        data: data as Prisma.InputJsonValue,
      })),
    });
  }

  /**
   * Tin nhắn mới (NEW_MESSAGE): mỗi hội thoại chỉ có một thông báo cho chuỗi tin người nhận chưa đọc.
   * Tin đầu chuỗi tạo thông báo mới và hẹn email (sendDeferredEmails gửi nếu tới hạn mà vẫn chưa đọc);
   * tin tiếp theo chỉ cập nhật số tin và đoạn trích. Gọi trong transaction đang khóa hội thoại.
   */
  async recordMessage(tx: Tx, input: MessageNotificationInput): Promise<Notification> {
    const ofConversation = {
      userId: input.userId,
      type: 'NEW_MESSAGE' as const,
      data: { path: ['conversationId'], equals: input.data.conversationId },
    };
    const existing = await tx.notification.findFirst({
      where: { ...ofConversation, readAt: null },
      orderBy: { id: 'desc' },
    });
    const decision = decideMessageNotification({
      wasUnread: input.wasUnread,
      existing: existing
        ? { id: existing.id, count: (existing.data as unknown as MessageNotificationData).count }
        : null,
    });
    if (decision.kind === 'update') {
      return tx.notification.update({
        where: { id: decision.notificationId },
        data: { data: { ...input.data, count: decision.count } },
      });
    }
    if (decision.kind === 'start') {
      // Chuỗi mới thay cho thông báo cũ của hội thoại: mỗi hội thoại một dòng trong danh sách thông báo
      await tx.notification.deleteMany({ where: ofConversation });
    }
    return tx.notification.create({
      data: {
        userId: input.userId,
        type: 'NEW_MESSAGE',
        data: { ...input.data, count: 1 },
        emailDueAt: decision.kind === 'start' ? input.emailDueAt : null,
      },
    });
  }

  /** Người dùng mở hội thoại: thông báo tin nhắn của hội thoại thành đã đọc, bỏ email đang hẹn */
  async markConversationRead(tx: Tx, userId: string, conversationId: string): Promise<number> {
    const { count } = await tx.notification.updateMany({
      where: {
        userId,
        type: 'NEW_MESSAGE',
        readAt: null,
        data: { path: ['conversationId'], equals: conversationId },
      },
      data: { readAt: new Date(), emailDueAt: null },
    });
    return count;
  }

  /**
   * Gửi các thông báo vừa ghi: báo realtime cho người nhận, gửi email ngay (trừ tin nhắn: email
   * được hoãn, xem sendDeferredEmails). Chỉ gọi sau khi transaction đã commit.
   */
  async dispatch(rows: Notification[]): Promise<void> {
    if (rows.length === 0) {
      return;
    }
    this.realtime.toUsers(
      rows.map((row) => row.userId),
      'notifications.changed',
    );
    await this.sendEmails(rows.filter((row) => row.type !== 'NEW_MESSAGE'));
  }

  /**
   * Job: gửi email đã hẹn (tin nhắn mới) tới hạn mà người nhận vẫn chưa đọc. Mỗi email gửi tối đa
   * một lần: dòng được khóa (SKIP LOCKED, nhiều instance không lấy trùng) và xóa hẹn trước khi gửi.
   */
  async sendDeferredEmails(now: Date): Promise<number> {
    const due = await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "Notification"
        WHERE "emailDueAt" <= ${now} AND "readAt" IS NULL
        ORDER BY "emailDueAt" LIMIT ${DEFERRED_EMAIL_BATCH}
        FOR UPDATE SKIP LOCKED`;
      if (rows.length === 0) {
        return [];
      }
      const ids = rows.map((row) => row.id);
      await tx.notification.updateMany({ where: { id: { in: ids } }, data: { emailDueAt: null } });
      return tx.notification.findMany({ where: { id: { in: ids } } });
    });
    await this.sendEmails(due);
    return due.length;
  }

  private async sendEmails(rows: Notification[]): Promise<void> {
    if (rows.length === 0) {
      return;
    }
    const users = await this.prisma.user.findMany({
      where: { id: { in: [...new Set(rows.map((row) => row.userId))] } },
      select: { id: true, email: true, firstName: true, locale: true },
    });
    const byId = new Map(users.map((user) => [user.id, user]));
    await Promise.all(
      rows.map(async (row) => {
        const user = byId.get(row.userId);
        if (!user) {
          return;
        }
        const content = toContent(row);
        const data = renderNotificationEmail(content, {
          firstName: user.firstName,
          url: `${this.webOrigin}/${user.locale}${notificationPath(content)}`,
        });
        if (!data) {
          return;
        }
        try {
          await this.mailer.send(NoticeMail, { to: user.email, data });
        } catch (error) {
          this.logger.error(`Failed to email notification ${row.id} (${row.type})`, error);
        }
      }),
    );
  }

  /** Mới nhất trước. Cursor là id (UUID v7, tăng theo thời gian tạo). */
  async list(userId: string, query: NotificationsQuery): Promise<Paginated<NotificationDto>> {
    if (query.cursor && !UUID.test(query.cursor)) {
      throw new AppException(ErrorCode.BAD_REQUEST, 'Invalid cursor');
    }
    const rows = await this.prisma.notification.findMany({
      where: { userId, ...(query.unread && { readAt: null }) },
      orderBy: { id: 'desc' },
      take: query.limit + 1,
      ...(query.cursor && { cursor: { id: query.cursor }, skip: 1 }),
    });
    const items = rows.slice(0, query.limit);
    return {
      items: items.map(toDto),
      nextCursor: rows.length > query.limit ? items.at(-1)!.id : null,
    };
  }

  async unreadCount(userId: string): Promise<UnreadNotificationCount> {
    const count = await this.prisma.notification.count({
      where: { userId, readAt: null },
    });
    return { count };
  }

  async markRead(userId: string, id: string): Promise<void> {
    const { count } = await this.prisma.notification.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: new Date(), emailDueAt: null },
    });
    if (count === 0) {
      // Đã đọc từ trước thì thôi; không có hoặc của người khác thì 404
      const exists = await this.prisma.notification.count({
        where: { id, userId },
      });
      if (exists === 0) {
        throw new NotFoundException();
      }
      return;
    }
    // Các tab khác của người dùng cập nhật số chưa đọc
    this.realtime.toUsers([userId], 'notifications.changed');
  }

  async markAllRead(userId: string): Promise<void> {
    const { count } = await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date(), emailDueAt: null },
    });
    if (count > 0) {
      this.realtime.toUsers([userId], 'notifications.changed');
    }
  }
}

function toContent(row: Notification): NotificationContent {
  return { type: row.type, data: row.data } as NotificationContent;
}

function toDto(row: Notification): NotificationDto {
  return {
    ...toContent(row),
    id: row.id,
    readAt: row.readAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}
