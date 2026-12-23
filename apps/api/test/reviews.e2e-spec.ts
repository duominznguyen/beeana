import { InMemoryMailTransport } from '@nestjs/mail';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  ErrorCode,
  type BookingReviewState,
  type ListingReviews,
  type NotificationDto,
  type Paginated,
  type PublicListingDetail,
  type PublicReview,
  type ReservationDetail,
  type TripDetail,
  type TripListItem,
} from '@beeana/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BookingsJobs } from '../src/bookings/bookings.jobs.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { ReviewsService } from '../src/reviews/reviews.service.js';
import { GuestFixtures, day } from './fixtures.js';
import { createTestApp } from './helpers.js';

type User = { id: string; email: string; cookie: string };

const HOI_AN = { lat: 15.8801, lng: 108.338 };
const DAY_MS = 24 * 60 * 60 * 1000;

const guestReview = {
  overallRating: 5,
  cleanlinessRating: 4,
  accuracyRating: 5,
  communicationRating: 5,
  locationRating: 4,
  checkInRating: 5,
  valueRating: 3,
  comment: 'Nhà sạch, chủ nhà nhiệt tình.',
};

describe('Reviews (e2e)', () => {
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

  /** Chuyến đi đã hoàn tất (nhận phòng `checkIn` ngày trước), còn `daysLeft` ngày để đánh giá */
  async function completedStay(host: User, guest: User, listingId: string, daysLeft = 14, checkIn = -5) {
    return fx.booking(listingId, host.id, guest.id, day(checkIn), day(checkIn + 2), {
      status: 'COMPLETED',
      completedAt: new Date(),
      reviewDeadlineAt: new Date(Date.now() + daysLeft * DAY_MS),
    });
  }

  function writeAsGuest(guest: User, bookingId: string, body: object = guestReview) {
    return http().put(`/trips/${bookingId}/review`).set('Cookie', guest.cookie).send(body);
  }

  function writeAsHost(host: User, bookingId: string, body: object) {
    return http().put(`/host/reservations/${bookingId}/review`).set('Cookie', host.cookie).send(body);
  }

  async function trip(guest: User, id: string): Promise<TripDetail> {
    return (await http().get(`/trips/${id}`).set('Cookie', guest.cookie).expect(200)).body as TripDetail;
  }

  async function reservation(host: User, id: string): Promise<ReservationDetail> {
    const res = await http().get(`/host/reservations/${id}`).set('Cookie', host.cookie).expect(200);
    return res.body as ReservationDetail;
  }

  async function listingReviews(listingId: string): Promise<ListingReviews> {
    return (await http().get(`/listings/${listingId}/reviews`).expect(200)).body as ListingReviews;
  }

  async function notificationsOf(user: User): Promise<NotificationDto[]> {
    const res = await http().get('/notifications').set('Cookie', user.cookie).expect(200);
    return (res.body as Paginated<NotificationDto>).items;
  }

  it('keeps reviews hidden until both sides have written, then publishes them together', async () => {
    const host = await fx.user('rv-host', { firstName: 'Lan' });
    const guest = await fx.user('rv-guest', { firstName: 'Khoa' });
    const listingId = await fx.listing(host.id, HOI_AN);
    const bookingId = await completedStay(host, guest, listingId);

    const first = await writeAsGuest(guest, bookingId).expect(200);
    expect(first.body as BookingReviewState).toMatchObject({
      status: 'SUBMITTED',
      editable: true,
      mine: { overallRating: 5, categories: { cleanliness: 4, value: 3 }, publishedAt: null },
      theirs: null,
    });
    // Host chưa thấy bài của khách, chỉ biết khách đã viết
    expect((await reservation(host, bookingId)).review).toMatchObject({
      status: 'OPEN',
      theirs: null,
      counterpartSubmitted: true,
    });
    const [nudge] = await notificationsOf(host);
    expect(nudge).toMatchObject({
      type: 'REVIEW_REMINDER',
      data: { reason: 'COUNTERPART', audience: 'host' },
    });
    expect(
      mailbox
        .assertSent({ to: host.email, subject: /^Khoa đã viết đánh giá/ })
        .link(`/vi/host/reservations/${bookingId}/review`),
    ).toBeTruthy();
    expect((await listingReviews(listingId)).items).toEqual([]);

    // Sửa được trước khi công bố
    await writeAsGuest(guest, bookingId, {
      ...guestReview,
      overallRating: 4,
      comment: 'Đẹp, hơi xa trung tâm.',
    }).expect(200);

    const published = await writeAsHost(host, bookingId, {
      overallRating: 5,
      comment: 'Khách gọn gàng.',
    }).expect(200);
    expect(published.body as BookingReviewState).toMatchObject({
      status: 'PUBLISHED',
      editable: false,
      theirs: { type: 'GUEST_TO_HOST', overallRating: 4, comment: 'Đẹp, hơi xa trung tâm.' },
    });
    expect((await trip(guest, bookingId)).review).toMatchObject({
      status: 'PUBLISHED',
      theirs: { type: 'HOST_TO_GUEST', overallRating: 5, categories: null, comment: 'Khách gọn gàng.' },
    });

    const reviews = await listingReviews(listingId);
    expect(reviews).toMatchObject({
      ratingAvg: 4,
      reviewCount: 1,
      categories: { cleanliness: 4, accuracy: 5, communication: 5, location: 4, checkIn: 5, value: 3 },
      nextCursor: null,
    });
    expect(reviews.items).toEqual([
      expect.objectContaining({
        author: expect.objectContaining({ id: guest.id, firstName: 'Khoa' }),
        overallRating: 4,
        stayMonth: day(-5).slice(0, 7),
        listing: { id: listingId, title: expect.any(String) },
        response: null,
      }),
    ]);
    const detail = (await http().get(`/listings/${listingId}`).expect(200)).body as PublicListingDetail;
    expect(detail).toMatchObject({ ratingAvg: 4, reviewCount: 1 });

    expect((await notificationsOf(guest)).map((n) => n.type)).toContain('REVIEW_PUBLISHED');
    expect((await notificationsOf(host)).map((n) => n.type)).toContain('REVIEW_PUBLISHED');

    const locked = await writeAsGuest(guest, bookingId).expect(409);
    expect(locked.body.error.code).toBe(ErrorCode.REVIEW_ALREADY_PUBLISHED);

    const aboutHost = await http().get(`/users/${host.id}/reviews`).query({ about: 'host' }).expect(200);
    expect((aboutHost.body as Paginated<PublicReview>).items.map((r) => r.author.id)).toEqual([guest.id]);
    const aboutGuest = await http().get(`/users/${guest.id}/reviews`).query({ about: 'guest' }).expect(200);
    expect((aboutGuest.body as Paginated<PublicReview>).items.map((r) => r.author.id)).toEqual([host.id]);

    // Host trả lời công khai một lần
    const guestReviewId = reviews.items[0].id;
    const reply = await http()
      .post(`/host/reviews/${guestReviewId}/response`)
      .set('Cookie', host.cookie)
      .send({ response: '  Cảm ơn bạn đã ghé!  ' })
      .expect(200);
    expect((reply.body as PublicReview).response).toMatchObject({ body: 'Cảm ơn bạn đã ghé!' });
    expect((await listingReviews(listingId)).items[0].response?.body).toBe('Cảm ơn bạn đã ghé!');
    const again = await http()
      .post(`/host/reviews/${guestReviewId}/response`)
      .set('Cookie', host.cookie)
      .send({ response: 'Lần nữa' })
      .expect(409);
    expect(again.body.error.code).toBe(ErrorCode.REVIEW_RESPONSE_EXISTS);
    await http()
      .post(`/host/reviews/${guestReviewId}/response`)
      .set('Cookie', guest.cookie)
      .send({ response: 'Không phải host' })
      .expect(404);
    const hostReviewId = (await trip(guest, bookingId)).review.theirs!.id;
    await http()
      .post(`/host/reviews/${hostReviewId}/response`)
      .set('Cookie', host.cookie)
      .send({ response: 'Bài của chính mình' })
      .expect(404);
  });

  it('only lets the two sides review a finished stay within the window', async () => {
    const host = await fx.user('rv-rules-host');
    const guest = await fx.user('rv-rules-guest');
    const outsider = await fx.user('rv-rules-outsider');
    const listingId = await fx.listing(host.id, HOI_AN);
    const bookingId = await completedStay(host, guest, listingId);

    await writeAsGuest(outsider, bookingId).expect(404);
    // Host không viết được bài của khách và ngược lại
    await writeAsGuest(host, bookingId).expect(404);
    await writeAsHost(guest, bookingId, { overallRating: 5, comment: 'x' }).expect(404);

    const missing = await writeAsGuest(guest, bookingId, { ...guestReview, cleanlinessRating: '' }).expect(
      400,
    );
    expect(missing.body.error.issues).toEqual([{ path: 'cleanlinessRating', message: 'ratingRequired' }]);
    const tooHigh = await writeAsHost(host, bookingId, { overallRating: 6, comment: '' }).expect(400);
    expect(tooHigh.body.error.issues).toEqual(
      expect.arrayContaining([
        { path: 'overallRating', message: 'ratingRequired' },
        { path: 'comment', message: 'required' },
      ]),
    );

    const upcoming = await fx.booking(listingId, host.id, guest.id, day(20), day(22));
    const notOpen = await writeAsGuest(guest, upcoming).expect(409);
    expect(notOpen.body.error.code).toBe(ErrorCode.REVIEW_NOT_OPEN);
    expect((await trip(guest, upcoming)).review).toMatchObject({ status: 'NOT_YET', deadline: null });

    const expired = await completedStay(host, guest, listingId, -1, -30);
    const closed = await writeAsGuest(guest, expired).expect(409);
    expect(closed.body.error.code).toBe(ErrorCode.REVIEW_WINDOW_CLOSED);
    expect((await trip(guest, expired)).review.status).toBe('CLOSED');

    await http().get('/listings/00000000-0000-7000-8000-000000000000/reviews').expect(404);
  });

  it('publishes a lone review once the window closes', async () => {
    const host = await fx.user('rv-lone-host');
    const guest = await fx.user('rv-lone-guest');
    const listingId = await fx.listing(host.id, HOI_AN);
    const bookingId = await fx.booking(listingId, host.id, guest.id, day(-20), day(-15), {
      status: 'COMPLETED',
      completedAt: new Date(Date.now() - 14 * DAY_MS),
      reviewDeadlineAt: new Date(Date.now() + 60 * 60 * 1000),
    });
    await writeAsHost(host, bookingId, { overallRating: 3, comment: 'Về hơi muộn.' }).expect(200);
    expect((await trip(guest, bookingId)).review.theirs).toBeNull();

    await app.get(ReviewsService).publishDue(new Date(Date.now() + 2 * 60 * 60 * 1000));
    const after = await prisma.review.findFirstOrThrow({ where: { bookingId } });
    expect(after.publishedAt).not.toBeNull();
    expect((await reservation(host, bookingId)).review.status).toBe('PUBLISHED');
    // Bài của host về khách: điểm listing không đổi
    expect((await listingReviews(listingId)).reviewCount).toBe(0);
    const [published] = await notificationsOf(guest);
    expect(published).toMatchObject({ type: 'REVIEW_PUBLISHED', data: { audience: 'guest', bookingId } });
  });

  it('opens the window when a stay completes and reminds whoever has not written', async () => {
    const host = await fx.user('rv-remind-host', { firstName: 'Minh' });
    const guest = await fx.user('rv-remind-guest', { firstName: 'An' });
    const listingId = await fx.listing(host.id, HOI_AN);
    const bookingId = await fx.booking(listingId, host.id, guest.id, day(-4), day(-2));

    const now = new Date();
    await app.get(BookingsJobs).completeFinishedStays(now);
    const completed = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });
    expect(completed.status).toBe('COMPLETED');
    expect(completed.reviewDeadlineAt?.getTime()).toBe(now.getTime() + 14 * DAY_MS);
    for (const user of [guest, host]) {
      const [reminder] = await notificationsOf(user);
      expect(reminder).toMatchObject({ type: 'REVIEW_REMINDER', data: { bookingId, reason: 'COMPLETED' } });
    }
    expect(
      mailbox
        .assertSent({ to: guest.email, subject: /^Chuyến đi của bạn thế nào\?/ })
        .link(`/vi/trips/${bookingId}/review`),
    ).toBeTruthy();
    const past = await http().get('/trips?tab=past').set('Cookie', guest.cookie).expect(200);
    expect((past.body as Paginated<TripListItem>).items).toEqual([
      expect.objectContaining({ id: bookingId, reviewDue: true }),
    ]);

    await writeAsGuest(guest, bookingId).expect(200);
    const nearDeadline = new Date(now.getTime() + 12 * DAY_MS);
    await app.get(ReviewsService).sendFinalReminders(nearDeadline);
    await app.get(ReviewsService).sendFinalReminders(nearDeadline);
    const finals = async (user: User) =>
      (await notificationsOf(user)).filter(
        (n) => n.type === 'REVIEW_REMINDER' && n.data.reason === 'FINAL' && n.data.bookingId === bookingId,
      );
    expect(await finals(host)).toHaveLength(1);
    expect(await finals(guest)).toHaveLength(0);
    const pastAfter = await http().get('/trips?tab=past').set('Cookie', guest.cookie).expect(200);
    expect((pastAfter.body as Paginated<TripListItem>).items[0].reviewDue).toBe(false);
  });
});
