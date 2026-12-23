import { InMemoryMailTransport } from '@nestjs/mail';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  nextSuperhostEvaluation,
  todayInVietnam,
  zonedInstant,
  type HostToday,
  type NotificationDto,
  type Paginated,
  type PublicListingDetail,
  type SuperhostStatus,
  type UserProfile,
} from '@beeana/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SuperhostService } from '../src/hosting/superhost.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { GuestFixtures, day } from './fixtures.js';
import { createTestApp } from './helpers.js';

type User = { id: string; email: string; cookie: string };
type BookingData = Parameters<GuestFixtures['booking']>[5];

const DA_LAT = { lat: 11.9404, lng: 108.4583 };
const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

describe('Hosting (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let fx: GuestFixtures;
  const mailbox = new InMemoryMailTransport();

  beforeAll(async () => {
    app = await createTestApp({ mailbox });
    prisma = app.get(PrismaService);
    fx = new GuestFixtures(app);
  });

  afterAll(async () => {
    await fx.cleanup();
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  async function notificationsOf(user: User): Promise<NotificationDto[]> {
    const res = await http().get('/notifications').set('Cookie', user.cookie).expect(200);
    return (res.body as Paginated<NotificationDto>).items;
  }

  /** Đánh giá khách viết về host, đã công bố */
  async function guestReview(bookingId: string, host: User, guest: User, listingId: string, rating: number) {
    await prisma.review.create({
      data: {
        bookingId,
        type: 'GUEST_TO_HOST',
        authorId: guest.id,
        subjectId: host.id,
        listingId,
        overallRating: rating,
        cleanlinessRating: rating,
        accuracyRating: rating,
        communicationRating: rating,
        locationRating: rating,
        checkInRating: rating,
        valueRating: rating,
        comment: 'Chỗ ở tuyệt vời.',
        publishedAt: new Date(),
      },
    });
  }

  /** Một lượt chờ host trả lời trong hội thoại mới của `guest` */
  async function hostResponse(
    host: User,
    guest: User,
    listingId: string,
    data: { kind?: 'INQUIRY' | 'BOOKING_REQUEST'; bookingId?: string; requestedAt: Date; respondedAt?: Date },
  ) {
    const conversation = await prisma.conversation.upsert({
      where: { listingId_guestId: { listingId, guestId: guest.id } },
      create: { listingId, guestId: guest.id, hostId: host.id, lastMessageAt: data.requestedAt },
      update: {},
    });
    await prisma.hostResponse.create({
      data: {
        conversationId: conversation.id,
        hostId: host.id,
        kind: data.kind ?? 'INQUIRY',
        bookingId: data.bookingId,
        requestedAt: data.requestedAt,
        respondedAt: data.respondedAt,
      },
    });
  }

  it('grants and revokes the superhost badge once per period, with a notification', async () => {
    const rising = await fx.user('sh-rising', { firstName: 'Lan' });
    const fading = await fx.user('sh-fading', { firstName: 'Minh', superhost: true });
    const guest = await fx.user('sh-guest');
    const listingId = await fx.listing(rising.id, DA_LAT);
    await fx.listing(fading.id, DA_LAT);

    // 3 chuyến, tổng 102 đêm: đạt điều kiện "ít nhất 3 chuyến và 100 đêm"
    for (const [checkIn, checkOut] of [
      [-120, -86],
      [-80, -46],
      [-40, -6],
    ]) {
      const bookingId = await fx.booking(listingId, rising.id, guest.id, day(checkIn), day(checkOut), {
        status: 'COMPLETED',
        completedAt: new Date(),
      });
      await guestReview(bookingId, rising, guest, listingId, 5);
    }
    const now = Date.now();
    await hostResponse(rising, guest, listingId, {
      requestedAt: new Date(now - 10 * DAY_MS),
      respondedAt: new Date(now - 10 * DAY_MS + 20 * MINUTE_MS),
    });

    const superhost = app.get(SuperhostService);
    const evaluationDay = day(1);
    const result = await superhost.evaluate(evaluationDay, [rising.id, fading.id]);
    expect(result).toEqual({ evaluated: 2, granted: 1, revoked: 1 });

    const risen = await prisma.user.findUniqueOrThrow({ where: { id: rising.id } });
    expect(risen.isSuperhost).toBe(true);
    expect(risen.superhostSince).toEqual(zonedInstant(evaluationDay, '00:00', 'Asia/Ho_Chi_Minh'));
    expect(await prisma.superhostEvaluation.findMany({ where: { hostId: rising.id } })).toEqual([
      expect.objectContaining({
        ratingAvg: 5,
        completedStays: 3,
        totalNights: 102,
        cancellationRate: 0,
        responseRate: 1,
        qualified: true,
      }),
    ]);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: fading.id } })).isSuperhost).toBe(false);
    expect(await prisma.superhostEvaluation.findFirst({ where: { hostId: fading.id } })).toMatchObject({
      ratingAvg: null,
      completedStays: 0,
      responseRate: null,
      qualified: false,
    });

    const [granted] = await notificationsOf(rising);
    expect(granted).toMatchObject({
      type: 'SUPERHOST_GRANTED',
      data: { periodEnd: day(0), ratingAvg: 5, completedStays: 3 },
    });
    expect((await notificationsOf(fading))[0]).toMatchObject({ type: 'SUPERHOST_REVOKED' });
    expect(
      mailbox
        .assertSent({ to: rising.email, subject: 'Chúc mừng, bạn đã là Chủ nhà siêu cấp' })
        .link('/vi/host'),
    ).toBeTruthy();
    mailbox.assertSent({ to: fading.email, subject: 'Bạn chưa giữ được danh hiệu Chủ nhà siêu cấp' });

    // Chạy lại cùng kỳ: không ghi thêm, không báo lại
    expect(await superhost.evaluate(evaluationDay, [rising.id, fading.id])).toEqual({
      evaluated: 0,
      granted: 0,
      revoked: 0,
    });
    expect(
      await prisma.superhostEvaluation.count({ where: { hostId: { in: [rising.id, fading.id] } } }),
    ).toBe(2);
    expect(await notificationsOf(rising)).toHaveLength(1);

    const status = (await http().get('/host/superhost').set('Cookie', rising.cookie).expect(200))
      .body as SuperhostStatus;
    expect(status).toMatchObject({
      isSuperhost: true,
      periodEnd: day(0),
      stats: { ratingAvg: 5, reviewCount: 3, completedStays: 3, totalNights: 102, responseRate: 1 },
      criteria: { minRatingAvg: 4.8, minCompletedStays: 10 },
      meets: { rating: true, stays: true, cancellation: true, response: true },
      nextEvaluationOn: nextSuperhostEvaluation(todayInVietnam()),
      lastEvaluation: { periodEnd: day(0), qualified: true },
    });
    const profile = (await http().get(`/users/${rising.id}`).expect(200)).body as UserProfile;
    expect(profile).toMatchObject({
      isSuperhost: true,
      hosting: { listingCount: 1, ratingAvg: 5, reviewCount: 3 },
      guestReviewCount: 0,
    });
  });

  it('shows the 30-day response rate and time on the listing page and the profile', async () => {
    const host = await fx.user('rr-host');
    const listingId = await fx.listing(host.id, DA_LAT);
    const guests = await Promise.all([1, 2, 3, 4, 5, 6, 7].map((n) => fx.user(`rr-guest-${n}`)));
    const now = Date.now();
    const at = (msAgo: number) => new Date(now - msAgo);

    // Trả lời sau 30 phút
    await hostResponse(host, guests[0], listingId, {
      requestedAt: at(5 * DAY_MS),
      respondedAt: at(5 * DAY_MS - 30 * MINUTE_MS),
    });
    // Yêu cầu đặt được trả lời sau 3 giờ
    const declined = await fx.booking(listingId, host.id, guests[1].id, day(20), day(22), {
      status: 'DECLINED',
    });
    await hostResponse(host, guests[1], listingId, {
      kind: 'BOOKING_REQUEST',
      bookingId: declined,
      requestedAt: at(4 * DAY_MS),
      respondedAt: at(4 * DAY_MS - 3 * HOUR_MS),
    });
    // Không trả lời, đã quá 24 giờ
    await hostResponse(host, guests[2], listingId, { requestedAt: at(3 * DAY_MS) });
    // Trả lời sau 30 giờ: tính là chưa phản hồi trong 24 giờ
    await hostResponse(host, guests[3], listingId, {
      requestedAt: at(2 * DAY_MS),
      respondedAt: at(2 * DAY_MS - 30 * HOUR_MS),
    });
    // Không tính: còn trong 24 giờ để trả lời
    const pending = await fx.booking(listingId, host.id, guests[4].id, day(60), day(62), {
      status: 'PENDING_HOST_APPROVAL',
    });
    await hostResponse(host, guests[4], listingId, {
      kind: 'BOOKING_REQUEST',
      bookingId: pending,
      requestedAt: at(2 * HOUR_MS),
    });
    // Không tính: khách rút yêu cầu sau 2 giờ
    const withdrawn = await fx.booking(listingId, host.id, guests[5].id, day(30), day(32), {
      status: 'CANCELLED_BY_GUEST',
      cancelledAt: at(6 * DAY_MS - 2 * HOUR_MS),
    });
    await hostResponse(host, guests[5], listingId, {
      kind: 'BOOKING_REQUEST',
      bookingId: withdrawn,
      requestedAt: at(6 * DAY_MS),
    });
    // Không tính: quá 30 ngày
    await hostResponse(host, guests[6], listingId, { requestedAt: at(40 * DAY_MS) });

    // 2/4 lượt được trả lời trong 24 giờ; trung vị của 30 phút, 3 giờ, 30 giờ là 3 giờ
    const expected = { responseRate: 0.5, responseTime: 'WITHIN_HOURS' };
    const listing = (await http().get(`/listings/${listingId}`).expect(200)).body as PublicListingDetail;
    expect(listing.host).toMatchObject({ id: host.id, ...expected });
    const profile = (await http().get(`/users/${host.id}`).expect(200)).body as UserProfile;
    expect(profile.hosting).toEqual({ listingCount: 1, ratingAvg: null, reviewCount: 0, ...expected });

    // Người chưa từng làm host
    const guestProfile = (await http().get(`/users/${guests[0].id}`).expect(200)).body as UserProfile;
    expect(guestProfile).toMatchObject({ hosting: null, guestReviewCount: 0 });
  });

  it('lists the stays of the day, the reviews to write and held payouts on the Today page', async () => {
    const host = await fx.user('td-host');
    const guest = await fx.user('td-guest', { firstName: 'Khoa' });
    const first = await fx.listing(host.id, DA_LAT);
    const second = await fx.listing(host.id, DA_LAT);
    const booking = (listingId: string, from: number, to: number, data: BookingData = {}) =>
      fx.booking(listingId, host.id, guest.id, day(from), day(to), data);

    const checkingOut = await booking(first, -2, 0);
    const arrivingToday = await booking(first, 0, 2);
    const upcoming = await booking(first, 5, 7);
    await booking(first, 40, 42);
    // Giờ nhận phòng hôm qua: tới hạn chi hay chưa tùy giờ chạy test, nên không có tiền chi
    const hosting = await booking(second, -1, 1, { hostPayout: 0n });
    const arrivingTomorrow = await booking(second, 1, 4);
    await booking(second, 10, 12, { status: 'PENDING_HOST_APPROVAL', confirmedAt: null });

    const deadline = new Date(Date.now() + 5 * DAY_MS);
    const toReview = await booking(first, -20, -18, { status: 'COMPLETED', reviewDeadlineAt: deadline });
    const reviewed = await booking(first, -30, -28, { status: 'COMPLETED', reviewDeadlineAt: deadline });
    await prisma.review.create({
      data: {
        bookingId: reviewed,
        type: 'HOST_TO_GUEST',
        authorId: host.id,
        subjectId: guest.id,
        listingId: first,
        overallRating: 5,
        comment: 'Khách tốt.',
      },
    });
    await booking(first, -40, -38, { status: 'COMPLETED', reviewDeadlineAt: new Date(Date.now() - DAY_MS) });

    const today = async () =>
      (await http().get('/host/today').set('Cookie', host.cookie).expect(200)).body as HostToday;
    const summary = await today();
    const ids = (items: { id: string }[]) => items.map((item) => item.id);
    expect(summary.today).toBe(day(0));
    expect(summary.counts).toEqual({ checkingOut: 1, hosting: 1, arriving: 2, upcoming: 1, reviews: 1 });
    expect(ids(summary.checkingOut)).toEqual([checkingOut]);
    expect(ids(summary.hosting)).toEqual([hosting]);
    expect(ids(summary.arriving)).toEqual([arrivingToday, arrivingTomorrow]);
    expect(ids(summary.upcoming)).toEqual([upcoming]);
    expect(summary.arriving[0]).toMatchObject({
      checkIn: day(0),
      guest: { id: guest.id, firstName: 'Khoa' },
      listing: { id: first },
    });
    expect(summary.reviews).toEqual([
      expect.objectContaining({
        reservationId: toReview,
        guest: expect.objectContaining({ id: guest.id }),
        listing: { id: first, title: expect.any(String) },
        deadline: deadline.toISOString(),
      }),
    ]);
    // 4 chuyến đã nhận phòng có tiền chi (trả phòng hôm nay + 3 chuyến cũ), chưa có phương thức nhận tiền
    expect(summary.payouts).toEqual({
      methodMissing: true,
      heldCount: 4,
      heldAmount: 4 * 850_000,
      currency: 'VND',
    });

    await http()
      .post('/host/payout-methods')
      .set('Cookie', host.cookie)
      .send({ bankName: 'ACB', accountHolderName: 'TRAN LAN', accountNumber: '12345678' })
      .expect(201);
    expect((await today()).payouts).toEqual({
      methodMissing: false,
      heldCount: 0,
      heldAmount: 0,
      currency: 'VND',
    });

    // Người khác không xem được
    const stranger = await fx.user('td-stranger');
    const other = (await http().get('/host/today').set('Cookie', stranger.cookie).expect(200))
      .body as HostToday;
    expect(other.counts).toEqual({ checkingOut: 0, hosting: 0, arriving: 0, upcoming: 0, reviews: 0 });
  });
});
