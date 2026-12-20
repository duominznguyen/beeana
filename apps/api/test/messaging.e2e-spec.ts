import { InMemoryMailTransport } from '@nestjs/mail';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type {
  ConversationDetail,
  ConversationListItem,
  MessageDto,
  NotificationDto,
  Paginated,
  StartedConversation,
  UnreadConversationCount,
} from '@beeana/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NotificationsService } from '../src/notifications/notifications.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { GuestFixtures, day } from './fixtures.js';
import { createTestApp } from './helpers.js';
import { connected, listenForSockets, nextEvent } from './realtime-client.js';

const DA_LAT = { lat: 11.9404, lng: 108.4583 };
type User = Awaited<ReturnType<GuestFixtures['user']>>;

describe('Messaging (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let fx: GuestFixtures;
  let sockets: Awaited<ReturnType<typeof listenForSockets>>;
  const mailbox = new InMemoryMailTransport();

  beforeAll(async () => {
    app = await createTestApp({ mailbox });
    prisma = app.get(PrismaService);
    fx = new GuestFixtures(app);
    sockets = await listenForSockets(app);
  });

  afterAll(async () => {
    sockets.closeAll();
    await fx.cleanup();
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  function start(user: User, listingId: string, body: string, status = 201) {
    return http().post('/conversations').set('Cookie', user.cookie).send({ listingId, body }).expect(status);
  }

  async function startConversation(
    user: User,
    listingId: string,
    body: string,
  ): Promise<StartedConversation> {
    return (await start(user, listingId, body)).body as StartedConversation;
  }

  function send(user: User, id: string, body: string, status = 201) {
    return http()
      .post(`/conversations/${id}/messages`)
      .set('Cookie', user.cookie)
      .send({ body })
      .expect(status);
  }

  function read(user: User, id: string) {
    return http().post(`/conversations/${id}/read`).set('Cookie', user.cookie).expect(204);
  }

  async function unread(user: User): Promise<UnreadConversationCount> {
    return (await http().get('/conversations/unread-count').set('Cookie', user.cookie).expect(200)).body;
  }

  async function inbox(user: User, query: Record<string, string>): Promise<Paginated<ConversationListItem>> {
    return (await http().get('/conversations').query(query).set('Cookie', user.cookie).expect(200)).body;
  }

  async function detail(user: User, id: string): Promise<ConversationDetail> {
    return (await http().get(`/conversations/${id}`).set('Cookie', user.cookie).expect(200)).body;
  }

  async function messages(user: User, id: string, query: Record<string, string> = {}) {
    return (
      await http().get(`/conversations/${id}/messages`).query(query).set('Cookie', user.cookie).expect(200)
    ).body as Paginated<MessageDto>;
  }

  async function messageNotifications(user: User): Promise<NotificationDto[]> {
    const page = (await http().get('/notifications').set('Cookie', user.cookie).expect(200))
      .body as Paginated<NotificationDto>;
    return page.items.filter((item) => item.type === 'NEW_MESSAGE');
  }

  async function party(label: string) {
    const host = await fx.user(`${label}-host`, { firstName: 'Minh' });
    const guest = await fx.user(`${label}-guest`, { firstName: 'Khoa' });
    const listingId = await fx.listing(host.id, DA_LAT, { title: 'Nhà gỗ đồi thông' });
    return { host, guest, listingId };
  }

  it('lets a guest ask before booking and the host answer', async () => {
    const { host, guest, listingId } = await party('ask');
    const started = await startConversation(
      guest,
      listingId,
      '  Chào anh, cuối tuần này nhà còn trống không?  ',
    );
    expect(started.message).toMatchObject({
      type: 'USER',
      sender: 'guest',
      body: 'Chào anh, cuối tuần này nhà còn trống không?',
      data: null,
    });
    const id = started.conversationId;

    expect(await unread(host)).toEqual({ guest: 0, host: 1 });
    expect(await unread(guest)).toEqual({ guest: 0, host: 0 });

    const [item] = (await inbox(host, { role: 'host' })).items;
    expect(item).toMatchObject({
      id,
      role: 'host',
      counterpart: { firstName: 'Khoa' },
      listing: { id: listingId, title: 'Nhà gỗ đồi thông' },
      lastMessage: { type: 'USER', sender: 'guest' },
      unread: true,
      stage: 'INQUIRY',
      booking: null,
    });
    expect((await inbox(guest, { role: 'guest' })).items[0]).toMatchObject({ id, unread: false });
    // Hộp thư theo vai: hội thoại khách gửi không nằm trong hộp thư host của chính khách
    expect((await inbox(guest, { role: 'host' })).items).toEqual([]);

    expect(await detail(host, id)).toMatchObject({
      role: 'host',
      counterpart: { id: guest.id, firstName: 'Khoa', identityVerified: true },
      listing: { id: listingId, published: true },
      stage: 'INQUIRY',
      booking: null,
    });
    expect((await detail(guest, id)).counterpartLastReadAt).toBeNull();

    await read(host, id);
    expect((await detail(guest, id)).counterpartLastReadAt).not.toBeNull();
    expect(await unread(host)).toEqual({ guest: 0, host: 0 });

    await send(host, id, 'Chào bạn, nhà vẫn còn trống nhé.');
    expect(await unread(guest)).toEqual({ guest: 1, host: 0 });
    const page = await messages(guest, id);
    expect(page.items.map((message) => [message.sender, message.body])).toEqual([
      ['host', 'Chào bạn, nhà vẫn còn trống nhé.'],
      ['guest', 'Chào anh, cuối tuần này nhà còn trống không?'],
    ]);

    // Lượt tin hỏi đầu tiên được ghi nhận và xong khi host nhắn lại; khách cảm ơn không mở lượt mới
    await send(guest, id, 'Cảm ơn anh!');
    const responses = await prisma.hostResponse.findMany({ where: { conversationId: id } });
    expect(responses).toHaveLength(1);
    expect(responses[0]).toMatchObject({ kind: 'INQUIRY', hostId: host.id });
    expect(responses[0].respondedAt!.getTime()).toBeGreaterThan(responses[0].requestedAt.getTime());

    // Nhắn lại từ trang listing thì nối tiếp hội thoại cũ
    expect((await startConversation(guest, listingId, 'Cho em hỏi thêm về chỗ đậu xe')).conversationId).toBe(
      id,
    );
    expect(
      (await http().get('/conversations/lookup').query({ listingId }).set('Cookie', guest.cookie)).body,
    ).toEqual({ id });
  });

  it('keeps conversations private to the guest and the host', async () => {
    const { guest, listingId } = await party('private');
    const outsider = await fx.user('private-outsider');
    const { conversationId: id } = await startConversation(guest, listingId, 'Xin chào');

    await http().get(`/conversations/${id}`).set('Cookie', outsider.cookie).expect(404);
    await http().get(`/conversations/${id}/messages`).set('Cookie', outsider.cookie).expect(404);
    await send(outsider, id, 'Chen ngang', 404);
    await http().post(`/conversations/${id}/read`).set('Cookie', outsider.cookie).expect(404);
    expect(
      (await http().get('/conversations/lookup').query({ listingId }).set('Cookie', outsider.cookie)).body,
    ).toEqual({ id: null });
    await http().get('/conversations').expect(401);
  });

  it('only lets verified guests start conversations about public listings of other hosts', async () => {
    const { host, guest, listingId } = await party('rules');
    const unverified = await fx.user('rules-unverified', { emailVerified: false });

    expect((await start(host, listingId, 'Tự nhắn cho mình', 403)).body.error.code).toBe(
      'MESSAGE_OWN_LISTING',
    );
    expect((await start(unverified, listingId, 'Xin chào', 403)).body.error.code).toBe('EMAIL_NOT_VERIFIED');
    const draft = await fx.listing(host.id, DA_LAT, { status: 'DRAFT' });
    await start(guest, draft, 'Xin chào', 404);

    const blank = await start(guest, listingId, '   ', 400);
    expect(blank.body.error).toMatchObject({
      code: 'VALIDATION_FAILED',
      issues: [{ path: 'body', message: 'required' }],
    });
    const long = await start(guest, listingId, 'a'.repeat(2001), 400);
    expect(long.body.error.issues).toEqual([{ path: 'body', message: 'tooLong' }]);

    // Listing bị ẩn: hội thoại cũ vẫn nhắn tiếp được, nhưng không mở hội thoại mới
    const { conversationId: id } = await startConversation(guest, listingId, 'Xin chào');
    await prisma.listing.update({ where: { id: listingId }, data: { status: 'SUSPENDED' } });
    await send(host, id, 'Chỗ ở đang tạm ẩn, bạn cần gì cứ nhắn nhé.');
    expect((await detail(guest, id)).listing.published).toBe(false);
    const other = await fx.user('rules-other');
    await start(other, listingId, 'Xin chào', 404);
  });

  it('filters the host inbox by stage, unread and listing, and pages it', async () => {
    const host = await fx.user('inbox-host', { firstName: 'Minh' });
    const first = await fx.listing(host.id, DA_LAT, { title: 'Phòng A' });
    const second = await fx.listing(host.id, DA_LAT, { title: 'Phòng B' });
    const asker = await fx.user('inbox-asker');
    const requester = await fx.user('inbox-requester');
    const booker = await fx.user('inbox-booker');

    const inquiry = await startConversation(asker, first, 'Phòng A còn trống không?');
    const pending = await startConversation(requester, second, 'Mình gửi yêu cầu đặt Phòng B nhé');
    await fx.booking(second, host.id, requester.id, day(30), day(32), {
      status: 'PENDING_HOST_APPROVAL',
      instantBook: false,
      confirmedAt: null,
    });
    const upcoming = await startConversation(booker, first, 'Mình đã đặt Phòng A');
    await fx.booking(first, host.id, booker.id, day(40), day(42));
    await read(host, upcoming.conversationId);

    const ids = async (query: Record<string, string>) =>
      (await inbox(host, { role: 'host', ...query })).items.map((item) => item.id);
    expect(await ids({})).toEqual([upcoming.conversationId, pending.conversationId, inquiry.conversationId]);
    expect(await ids({ filter: 'inquiry' })).toEqual([inquiry.conversationId]);
    expect(await ids({ filter: 'pending' })).toEqual([pending.conversationId]);
    expect(await ids({ filter: 'upcoming' })).toEqual([upcoming.conversationId]);
    expect(await ids({ filter: 'unread' })).toEqual([pending.conversationId, inquiry.conversationId]);
    expect(await ids({ listingId: second })).toEqual([pending.conversationId]);
    expect(await ids({ filter: 'past' })).toEqual([]);

    const [pendingItem] = (await inbox(host, { role: 'host', filter: 'pending' })).items;
    expect(pendingItem.booking).toMatchObject({
      status: 'PENDING_HOST_APPROVAL',
      checkIn: day(30),
      checkOut: day(32),
    });

    const firstPage = await inbox(host, { role: 'host', limit: '2' });
    expect(firstPage.items.map((item) => item.id)).toEqual([upcoming.conversationId, pending.conversationId]);
    const secondPage = await inbox(host, { role: 'host', limit: '2', cursor: firstPage.nextCursor! });
    expect(secondPage).toEqual({
      items: [expect.objectContaining({ id: inquiry.conversationId })],
      nextCursor: null,
    });
    await http()
      .get('/conversations')
      .query({ role: 'host', cursor: 'bad' })
      .set('Cookie', host.cookie)
      .expect(400);
  });

  it('sends one email per unread streak, only if it is still unread after a while', async () => {
    const { host, guest, listingId } = await party('mail');
    const notifications = app.get(NotificationsService);
    const later = () => new Date(Date.now() + 6 * 60_000);
    const hostMails = () => mailbox.filter({ to: host.email, subject: /^Tin nhắn mới từ Khoa/ });

    const { conversationId: id } = await startConversation(guest, listingId, 'Nhà có chỗ đậu ô tô không?');
    await send(guest, id, 'Nhà mình có 2 xe.');
    const [notice] = await messageNotifications(host);
    expect(notice).toMatchObject({
      readAt: null,
      data: {
        audience: 'host',
        conversationId: id,
        senderName: 'Khoa',
        preview: 'Nhà mình có 2 xe.',
        count: 2,
      },
    });
    expect(await messageNotifications(host)).toHaveLength(1);
    expect(hostMails()).toHaveLength(0);

    await notifications.sendDeferredEmails(later());
    expect(hostMails()).toHaveLength(1);
    const mail = mailbox.assertSent({ to: host.email, subject: /^Tin nhắn mới từ Khoa/ });
    expect(mail.text).toContain('Khoa đã gửi 2 tin nhắn');
    expect(mail.link(`/vi/host/inbox/${id}`).origin).toBe('http://localhost:3100');
    await notifications.sendDeferredEmails(later());
    expect(hostMails()).toHaveLength(1);

    // Mở hội thoại: thông báo thành đã đọc; tin tiếp theo bắt đầu chuỗi mới và một email mới
    await read(host, id);
    expect((await messageNotifications(host))[0].readAt).not.toBeNull();
    await send(guest, id, 'Em đến lúc 15h nhé.');
    await notifications.sendDeferredEmails(later());
    expect(hostMails()).toHaveLength(2);

    // Đọc trước khi tới hạn thì không có email
    await read(host, id);
    await send(guest, id, 'Cảm ơn anh!');
    await read(host, id);
    await notifications.sendDeferredEmails(later());
    expect(hostMails()).toHaveLength(2);
    expect(await messageNotifications(host)).toHaveLength(1);
  });

  it('pushes new messages and read receipts to both sides in realtime', async () => {
    const { host, guest, listingId } = await party('live');
    const { conversationId: id } = await startConversation(guest, listingId, 'Xin chào');
    const hostSocket = sockets.connect({ cookie: host.cookie });
    const guestSocket = sockets.connect({ cookie: guest.cookie });
    await Promise.all([connected(hostSocket), connected(guestSocket)]);

    const toHost = nextEvent(hostSocket, 'message.created');
    const echo = nextEvent(guestSocket, 'message.created');
    const hostBell = nextEvent(hostSocket, 'notifications.changed');
    const sent = (await send(guest, id, 'Anh ơi?')).body as MessageDto;
    const [[hostEvent], [guestEvent]] = await Promise.all([toHost, echo, hostBell]);
    expect(hostEvent).toEqual({ conversationId: id, role: 'host', message: sent });
    expect(guestEvent).toEqual({ conversationId: id, role: 'guest', message: sent });

    const receipt = nextEvent(guestSocket, 'conversation.read');
    await read(host, id);
    const [readEvent] = await receipt;
    expect(readEvent).toMatchObject({ conversationId: id, reader: 'host' });
  });

  it('creates one conversation when the same guest writes twice at once', async () => {
    const { guest, listingId } = await party('race');
    const [a, b] = await Promise.all([
      startConversation(guest, listingId, 'Tin thứ nhất'),
      startConversation(guest, listingId, 'Tin thứ hai'),
    ]);
    expect(a.conversationId).toBe(b.conversationId);
    expect((await messages(guest, a.conversationId)).items).toHaveLength(2);
  });
});
