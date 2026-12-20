import { InMemoryMailTransport } from '@nestjs/mail';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NotificationsService } from '../src/notifications/notifications.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { GuestFixtures } from './fixtures.js';
import { createTestApp } from './helpers.js';
import {
  collect,
  connected,
  disconnected,
  listenForSockets,
  nextEvent,
  rejected,
} from './realtime-client.js';

describe('Realtime (e2e)', () => {
  let app: NestExpressApplication;
  let fx: GuestFixtures;
  let sockets: Awaited<ReturnType<typeof listenForSockets>>;
  const mailbox = new InMemoryMailTransport();

  beforeAll(async () => {
    app = await createTestApp({ mailbox });
    fx = new GuestFixtures(app);
    sockets = await listenForSockets(app);
  });

  afterAll(async () => {
    sockets.closeAll();
    await fx.cleanup();
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  /** Ghi một thông báo như service nghiệp vụ: trong transaction, rồi dispatch sau commit */
  async function notify(userId: string) {
    const service = app.get(NotificationsService);
    const rows = await app.get(PrismaService).$transaction((tx) =>
      service.create(tx, [
        {
          userId,
          type: 'LISTING_PUBLISHED',
          data: { listingId: randomUUID(), listingTitle: 'Nhà gỗ', reason: null },
        },
      ]),
    );
    await service.dispatch(rows);
  }

  it('authenticates the handshake with the session cookie and pushes notification changes', async () => {
    const user = await fx.user('rt-user');
    const other = await fx.user('rt-other');
    const socket = sockets.connect({ cookie: user.cookie });
    const otherSocket = sockets.connect({ cookie: other.cookie });
    await Promise.all([connected(socket), connected(otherSocket)]);
    const otherEvents = collect(otherSocket, 'notifications.changed');

    const changed = nextEvent(socket, 'notifications.changed');
    await notify(user.id);
    await changed;

    // Đọc thông báo ở tab này: các tab khác của người dùng cũng được báo
    const [notification] = (await http().get('/notifications').set('Cookie', user.cookie).expect(200)).body
      .items as { id: string }[];
    const readChanged = nextEvent(socket, 'notifications.changed');
    await http().post(`/notifications/${notification.id}/read`).set('Cookie', user.cookie).expect(204);
    await readChanged;

    expect(otherEvents).toHaveLength(0);
  });

  it('rejects sockets without a session or from another site', async () => {
    const user = await fx.user('rt-reject');
    expect((await rejected(sockets.connect())).message).toBe('UNAUTHORIZED');
    expect((await rejected(sockets.connect({ cookie: '__Host-sid=not-a-real-token' }))).message).toBe(
      'UNAUTHORIZED',
    );
    // Trang ở origin khác không dùng được cookie của người dùng (chống chiếm phiên qua WebSocket)
    const crossSite = sockets.connect({ cookie: user.cookie, origin: 'https://evil.example' });
    expect((await rejected(crossSite)).message).toBe('UNAUTHORIZED');
  });

  it('disconnects the sockets of a session that signs out, and of every session on sign-out everywhere', async () => {
    const user = await fx.user('rt-signout');
    const secondCookie = await fx.signIn(user.email);
    const first = sockets.connect({ cookie: user.cookie });
    const second = sockets.connect({ cookie: secondCookie });
    await Promise.all([connected(first), connected(second)]);

    const firstClosed = disconnected(first);
    await http().post('/auth/sign-out').set('Cookie', user.cookie).expect(204);
    expect(await firstClosed).toBe('io server disconnect');
    expect(second.connected).toBe(true);

    const third = sockets.connect({ cookie: await fx.signIn(user.email) });
    await connected(third);
    const secondClosed = disconnected(second);
    const thirdClosed = disconnected(third);
    await http().post('/auth/sign-out-everywhere').set('Cookie', secondCookie).expect(204);
    expect(await Promise.all([secondClosed, thirdClosed])).toEqual([
      'io server disconnect',
      'io server disconnect',
    ]);
  });

  it('disconnects a user suspended by an admin', async () => {
    const admin = await fx.user('rt-admin', { role: 'ADMIN' });
    const user = await fx.user('rt-suspended');
    const socket = sockets.connect({ cookie: user.cookie });
    await connected(socket);

    const closed = disconnected(socket);
    await http()
      .post(`/admin/users/${user.id}/suspend`)
      .set('Cookie', admin.cookie)
      .send({ reason: 'Spam' })
      .expect(200);
    expect(await closed).toBe('io server disconnect');
    expect((await rejected(sockets.connect({ cookie: user.cookie }))).message).toBe('UNAUTHORIZED');
  });
});
