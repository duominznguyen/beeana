import { InMemoryMailTransport } from '@nestjs/mail';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NotificationDto, Paginated } from '@beeana/shared';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NotificationsService, type NotificationEvent } from '../src/notifications/notifications.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { GuestFixtures } from './fixtures.js';
import { createTestApp } from './helpers.js';

describe('Notifications (e2e)', () => {
  let app: NestExpressApplication;
  let fixtures: GuestFixtures;
  const mailbox = new InMemoryMailTransport();

  beforeAll(async () => {
    app = await createTestApp({ mailbox });
    fixtures = new GuestFixtures(app);
  });

  afterAll(async () => {
    // Thông báo bị xóa theo user (onDelete: Cascade)
    await fixtures.cleanup();
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  function listingEvent(userId: string, title: string): NotificationEvent {
    return {
      userId,
      type: 'LISTING_PUBLISHED',
      data: { listingId: randomUUID(), listingTitle: title, reason: null },
    };
  }

  /** Ghi thông báo như các service nghiệp vụ: trong transaction, rồi gửi email sau commit */
  async function notify(...events: NotificationEvent[]) {
    const service = app.get(NotificationsService);
    const rows = await app.get(PrismaService).$transaction((tx) => service.create(tx, events));
    await service.dispatch(rows);
    return rows;
  }

  async function list(cookie: string, query = '') {
    const res = await http().get(`/notifications${query}`).set('Cookie', cookie).expect(200);
    return res.body as Paginated<NotificationDto>;
  }

  async function unread(cookie: string) {
    const res = await http().get('/notifications/unread-count').set('Cookie', cookie).expect(200);
    return (res.body as { count: number }).count;
  }

  it('requires signing in', async () => {
    await http().get('/notifications').expect(401);
    await http().get('/notifications/unread-count').expect(401);
  });

  it('lists newest first with a cursor, counts and marks unread ones', async () => {
    const user = await fixtures.user('notify-list');
    const other = await fixtures.user('notify-other');
    const [first, second, third] = await notify(
      listingEvent(user.id, 'Một'),
      listingEvent(user.id, 'Hai'),
      listingEvent(user.id, 'Ba'),
    );
    const [foreign] = await notify(listingEvent(other.id, 'Của người khác'));

    const page = await list(user.cookie, '?limit=2');
    expect(page.items.map((item) => item.id)).toEqual([third.id, second.id]);
    expect(page.items[0]).toMatchObject({
      type: 'LISTING_PUBLISHED',
      data: { listingTitle: 'Ba' },
      readAt: null,
    });
    const rest = await list(user.cookie, `?limit=2&cursor=${page.nextCursor}`);
    expect(rest.items.map((item) => item.id)).toEqual([first.id]);
    expect(rest.nextCursor).toBeNull();
    await http().get('/notifications?cursor=abc').set('Cookie', user.cookie).expect(400);
    expect(await unread(user.cookie)).toBe(3);

    await http().post(`/notifications/${second.id}/read`).set('Cookie', user.cookie).expect(204);
    // Đọc lại lần nữa vẫn được
    await http().post(`/notifications/${second.id}/read`).set('Cookie', user.cookie).expect(204);
    expect(await unread(user.cookie)).toBe(2);
    const unreadOnly = await list(user.cookie, '?unread=true');
    expect(unreadOnly.items.map((item) => item.id)).toEqual([third.id, first.id]);

    // Thông báo của người khác: như không tồn tại
    await http().post(`/notifications/${foreign.id}/read`).set('Cookie', user.cookie).expect(404);
    await http().post('/notifications/not-a-uuid/read').set('Cookie', user.cookie).expect(400);

    await http().post('/notifications/read-all').set('Cookie', user.cookie).expect(204);
    expect(await unread(user.cookie)).toBe(0);
    expect(await unread(other.cookie)).toBe(1);
  });

  it('emails each notification with a link in the recipient language', async () => {
    const user = await fixtures.user('notify-mail');
    const [row] = await notify(listingEvent(user.id, 'Nhà gỗ'));
    const mail = mailbox.assertSent({
      subject: 'Chỗ ở đã được công khai · Nhà gỗ',
    });
    expect(mail.text).toContain('Chào Lan,');
    const data = row.data as { listingId: string };
    expect(mail.link(`/vi/rooms/${data.listingId}`).origin).toBe('http://localhost:3100');
  });

  it('keeps the notification when the email fails', async () => {
    const user = await fixtures.user('notify-fail');
    mailbox.failNext(new Error('SMTP down'));
    await expect(notify(listingEvent(user.id, 'Lỗi email'))).resolves.toHaveLength(1);
    expect(await unread(user.cookie)).toBe(1);
  });
});
