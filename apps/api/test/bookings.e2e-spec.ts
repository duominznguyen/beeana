import { InMemoryMailTransport } from '@nestjs/mail';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  ErrorCode,
  type AdminBookingDetail,
  type AdminBookingListItem,
  type BookingPreview,
  type CancellationPreview,
  type ConversationListItem,
  type CreatedBooking,
  type MessageDto,
  type MockPaymentSession,
  type NotificationDto,
  type Paginated,
  type ReservationDetail,
  type ReservationListItem,
  type StartedConversation,
  type TripDetail,
  type TripListItem,
} from '@beeana/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BOOKING_CODE_PATTERN } from '../src/bookings/booking-code.js';
import { BookingsJobs } from '../src/bookings/bookings.jobs.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { GuestFixtures, PRIVATE_LISTING_KEYS, allKeys, day } from './fixtures.js';
import { createTestApp } from './helpers.js';

type User = { id: string; email: string; cookie: string };

const DA_LAT = { lat: 11.9404, lng: 108.4583 };

describe('Bookings (e2e)', () => {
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

  function preview(user: User, listingId: string, checkIn: string, checkOut: string, guests = 2) {
    return http()
      .get('/bookings/preview')
      .query({ listingId, checkIn, checkOut, guests })
      .set('Cookie', user.cookie);
  }

  /** Bấm nút cuối với đúng tổng tiền đang hiển thị; `status` là mã HTTP mong đợi */
  async function book(
    user: User,
    listingId: string,
    checkIn: string,
    checkOut: string,
    extra: { message?: string; guests?: number; expectedTotal?: number } = {},
    status = 201,
  ) {
    const res = await preview(user, listingId, checkIn, checkOut).expect(200);
    const total = (res.body as BookingPreview).quote.total;
    return http()
      .post('/bookings')
      .set('Cookie', user.cookie)
      .send({ listingId, checkIn, checkOut, guests: 2, expectedTotal: total, ...extra })
      .expect(status);
  }

  function pay(user: User, paymentId: string, outcome: 'SUCCESS' | 'FAILURE' = 'SUCCESS') {
    return http().post(`/payments/mock/${paymentId}/complete`).set('Cookie', user.cookie).send({ outcome });
  }

  /** Đặt rồi thanh toán thành công qua cổng giả lập */
  async function bookAndPay(
    user: User,
    listingId: string,
    checkIn: string,
    checkOut: string,
    extra: { message?: string } = {},
  ): Promise<CreatedBooking> {
    const created = (await book(user, listingId, checkIn, checkOut, extra)).body as CreatedBooking;
    await pay(user, created.paymentId).expect(200);
    return created;
  }

  async function trip(user: User, id: string): Promise<TripDetail> {
    return (await http().get(`/trips/${id}`).set('Cookie', user.cookie).expect(200)).body as TripDetail;
  }

  async function reservation(user: User, id: string): Promise<ReservationDetail> {
    return (await http().get(`/host/reservations/${id}`).set('Cookie', user.cookie).expect(200))
      .body as ReservationDetail;
  }

  async function notificationsOf(user: User): Promise<NotificationDto[]> {
    const res = await http().get('/notifications').set('Cookie', user.cookie).expect(200);
    return (res.body as Paginated<NotificationDto>).items;
  }

  describe('Instant Book', () => {
    it('confirms through the mock gateway and only then reveals the address', async () => {
      const host = await fx.user('bk-host');
      const guest = await fx.user('bk-guest');
      const outsider = await fx.user('bk-outsider');
      const listingId = await fx.listing(host.id, DA_LAT, {
        instantBook: true,
        checkInInstructions: 'Mã khóa cửa 2468',
      });

      const previewRes = await preview(guest, listingId, day(30), day(32)).expect(200);
      const quote = previewRes.body as BookingPreview;
      expect(quote).toMatchObject({
        mode: 'INSTANT',
        instantBookNeedsTrackRecord: false,
        guests: 2,
        guest: { emailVerified: true, identityVerified: true },
        paymentWindowMinutes: 15,
        requestResponseHours: 24,
      });
      // Giờ nhận phòng 14:00 giờ Việt Nam
      expect(quote.checkInAt).toBe(`${day(30)}T07:00:00.000Z`);
      expect(quote.refundSchedule[0]).toMatchObject({ refundPercent: 100, refundAmount: quote.quote.total });
      for (const key of PRIVATE_LISTING_KEYS) {
        expect(allKeys(quote).has(key)).toBe(false);
      }

      const createdRes = await book(guest, listingId, day(30), day(32));
      const created = createdRes.body as CreatedBooking;
      expect(created.code).toMatch(BOOKING_CODE_PATTERN);
      const holdMinutes = (new Date(created.expiresAt).getTime() - Date.now()) / 60_000;
      expect(holdMinutes).toBeGreaterThan(14);
      expect(holdMinutes).toBeLessThanOrEqual(15);

      // Chưa thanh toán: chưa có địa chỉ, chưa hiện ở Chuyến đi và phía host
      const unpaid = await trip(guest, created.bookingId);
      expect(unpaid).toMatchObject({
        status: 'AWAITING_PAYMENT',
        address: null,
        pendingPaymentId: created.paymentId,
      });
      expect(allKeys(unpaid).has('formattedAddress')).toBe(false);
      const upcomingBefore = await http().get('/trips').set('Cookie', guest.cookie).expect(200);
      expect((upcomingBefore.body as Paginated<TripListItem>).items).toHaveLength(0);
      await http().get(`/host/reservations/${created.bookingId}`).set('Cookie', host.cookie).expect(404);

      const session = await http()
        .get(`/payments/mock/${created.paymentId}`)
        .set('Cookie', guest.cookie)
        .expect(200);
      expect(session.body).toMatchObject({
        status: 'PENDING',
        intent: 'CAPTURE',
        amount: quote.quote.total,
        booking: {
          code: created.code,
          status: 'AWAITING_PAYMENT',
          listingId,
          checkIn: day(30),
          guestCount: 2,
        },
      });
      // Người khác không mở được cổng hay chuyến đi
      await http().get(`/payments/mock/${created.paymentId}`).set('Cookie', outsider.cookie).expect(404);
      await pay(outsider, created.paymentId).expect(404);
      await http().get(`/trips/${created.bookingId}`).set('Cookie', outsider.cookie).expect(404);

      const paid = (await pay(guest, created.paymentId).expect(200)).body as MockPaymentSession;
      expect(paid).toMatchObject({ status: 'CAPTURED', booking: { status: 'CONFIRMED', expiresAt: null } });
      await pay(guest, created.paymentId).expect(409);

      const confirmed = await trip(guest, created.bookingId);
      expect(confirmed).toMatchObject({
        status: 'CONFIRMED',
        instantBook: true,
        canCancel: true,
        pendingPaymentId: null,
        money: { paid: quote.quote.total, held: 0, refunded: 0 },
        address: {
          formattedAddress: '12 Đường Bí Mật, Phường Thử, Lâm Đồng',
          position: DA_LAT,
          checkInInstructions: 'Mã khóa cửa 2468',
        },
      });
      const upcoming = await http().get('/trips?tab=upcoming').set('Cookie', guest.cookie).expect(200);
      expect((upcoming.body as Paginated<TripListItem>).items.map((item) => item.id)).toEqual([
        created.bookingId,
      ]);

      const forHost = await reservation(host, created.bookingId);
      const fee = Math.round((quote.quote.total * 1500) / 10_000);
      expect(forHost).toMatchObject({
        status: 'CONFIRMED',
        hostFeeBps: 1500,
        hostFeeAmount: fee,
        hostPayout: quote.quote.total - fee,
        canRespond: false,
        canCancel: true,
        guest: { id: guest.id, firstName: 'Lan', completedTrips: 0 },
      });
      expect(allKeys(forHost).has('email')).toBe(false);
      expect(allKeys(forHost).has('lastName')).toBe(false);

      const [guestNotice] = await notificationsOf(guest);
      expect(guestNotice).toMatchObject({
        type: 'BOOKING_CONFIRMED',
        data: { audience: 'guest', bookingId: created.bookingId, code: created.code, counterpartName: 'Lan' },
      });
      const [hostNotice] = await notificationsOf(host);
      expect(hostNotice).toMatchObject({ type: 'BOOKING_CONFIRMED', data: { audience: 'host' } });
      const mail = mailbox.assertSent({ to: guest.email, subject: /^Đặt phòng đã được xác nhận/ });
      expect(mail.link(`/vi/trips/${created.bookingId}`)).toBeTruthy();
      expect(
        mailbox.assertSent({ to: host.email }).link(`/vi/host/reservations/${created.bookingId}`),
      ).toBeTruthy();

      const history = await prisma.auditLog.findMany({
        where: { entityType: 'Booking', entityId: created.bookingId },
        orderBy: { createdAt: 'asc' },
      });
      expect(history.map((entry) => entry.action)).toEqual(['booking.created', 'booking.confirmed']);
    });

    it('lets only one of two guests booking the same nights at once get them', async () => {
      const host = await fx.user('race-host');
      const [first, second] = await Promise.all([fx.user('race-a'), fx.user('race-b')]);
      const listingId = await fx.listing(host.id, DA_LAT, { instantBook: true });
      const total = ((await preview(first, listingId, day(40), day(43)).expect(200)).body as BookingPreview)
        .quote.total;

      const attempt = (user: User, checkIn: string, checkOut: string) =>
        http()
          .post('/bookings')
          .set('Cookie', user.cookie)
          .send({ listingId, checkIn, checkOut, guests: 1, expectedTotal: total });
      const results = await Promise.all([
        attempt(first, day(40), day(43)),
        attempt(second, day(40), day(43)),
      ]);
      expect(results.map((res) => res.status).sort((a, b) => a - b)).toEqual([201, 409]);
      const loser = results.find((res) => res.status === 409)!;
      expect(loser.body.error.code).toBe(ErrorCode.LISTING_DATES_UNAVAILABLE);
      expect(await prisma.booking.count({ where: { listingId, status: 'AWAITING_PAYMENT' } })).toBe(1);

      // Đặt phòng chạy đua với host chặn lịch: cũng chỉ một bên thắng
      const nights = ((await preview(first, listingId, day(50), day(52)).expect(200)).body as BookingPreview)
        .quote.total;
      const [booking, block] = await Promise.all([
        http()
          .post('/bookings')
          .set('Cookie', second.cookie)
          .send({ listingId, checkIn: day(50), checkOut: day(52), guests: 1, expectedTotal: nights }),
        http()
          .put(`/host/listings/${listingId}/calendar`)
          .set('Cookie', host.cookie)
          .send({ from: day(51), to: day(51), isBlocked: true }),
      ]);
      expect([booking.status, block.status].sort((a, b) => a - b)).toEqual(
        booking.status === 201 ? [201, 409] : [200, 409],
      );
      if (booking.status === 201) {
        expect(block.body.error.code).toBe(ErrorCode.CALENDAR_DATES_BOOKED);
      } else {
        expect(booking.body.error.code).toBe(ErrorCode.LISTING_DATES_UNAVAILABLE);
      }
    });
  });

  describe('Request to Book', () => {
    it('holds the money until the host accepts', async () => {
      const host = await fx.user('rq-host');
      const otherHost = await fx.user('rq-other-host');
      const guest = await fx.user('rq-guest');
      const listingId = await fx.listing(host.id, DA_LAT, { instantBook: false });

      const quote = (await preview(guest, listingId, day(20), day(23)).expect(200)).body as BookingPreview;
      expect(quote.mode).toBe('REQUEST');
      const noMessage = await book(guest, listingId, day(20), day(23), { message: '  ' }, 400);
      expect(noMessage.body.error.code).toBe(ErrorCode.BOOKING_MESSAGE_REQUIRED);

      const created = (
        await book(guest, listingId, day(20), day(23), { message: 'Gia đình tôi đi nghỉ cuối năm' })
      ).body as CreatedBooking;
      const session = await http()
        .get(`/payments/mock/${created.paymentId}`)
        .set('Cookie', guest.cookie)
        .expect(200);
      expect(session.body.intent).toBe('AUTHORIZE');
      const held = (await pay(guest, created.paymentId).expect(200)).body as MockPaymentSession;
      expect(held).toMatchObject({ status: 'AUTHORIZED', booking: { status: 'PENDING_HOST_APPROVAL' } });

      const pending = await trip(guest, created.bookingId);
      expect(pending).toMatchObject({
        status: 'PENDING_HOST_APPROVAL',
        address: null,
        canCancel: true,
        money: { paid: 0, held: quote.quote.total },
      });
      const answerHours = (new Date(pending.expiresAt!).getTime() - Date.now()) / 3_600_000;
      expect(answerHours).toBeGreaterThan(23.9);
      expect(answerHours).toBeLessThanOrEqual(24);

      const [received] = await notificationsOf(host);
      expect(received).toMatchObject({
        type: 'BOOKING_REQUEST_RECEIVED',
        data: { audience: 'host', bookingId: created.bookingId, expiresAt: pending.expiresAt },
      });
      expect(mailbox.assertSent({ to: host.email, subject: /^Yêu cầu đặt phòng mới/ }).text).toContain(
        'Trả lời yêu cầu',
      );
      const list = await http().get('/host/reservations?tab=pending').set('Cookie', host.cookie).expect(200);
      expect((list.body as Paginated<ReservationListItem>).items).toEqual([
        expect.objectContaining({ id: created.bookingId, expiresAt: pending.expiresAt, instantBook: false }),
      ]);
      expect(await reservation(host, created.bookingId)).toMatchObject({
        canRespond: true,
        guestMessage: 'Gia đình tôi đi nghỉ cuối năm',
      });

      await http()
        .post(`/host/reservations/${created.bookingId}/accept`)
        .set('Cookie', otherHost.cookie)
        .expect(404);
      const accepted = await http()
        .post(`/host/reservations/${created.bookingId}/accept`)
        .set('Cookie', host.cookie)
        .expect(200);
      expect(accepted.body).toMatchObject({ status: 'CONFIRMED', canRespond: false, expiresAt: null });
      const again = await http()
        .post(`/host/reservations/${created.bookingId}/accept`)
        .set('Cookie', host.cookie)
        .expect(409);
      expect(again.body.error.code).toBe(ErrorCode.BOOKING_STATUS_CONFLICT);

      const confirmed = await trip(guest, created.bookingId);
      expect(confirmed.money).toEqual({ paid: quote.quote.total, held: 0, refunded: 0 });
      expect(confirmed.address).not.toBeNull();
      const [acceptedNotice] = await notificationsOf(guest);
      expect(acceptedNotice).toMatchObject({ type: 'BOOKING_REQUEST_ACCEPTED', data: { audience: 'guest' } });
    });

    it('releases the hold when the host declines, the guest withdraws or nobody answers in time', async () => {
      const host = await fx.user('rq2-host');
      const guest = await fx.user('rq2-guest');
      const listingId = await fx.listing(host.id, DA_LAT, { instantBook: false });
      const message = 'Xin chào';

      const declined = await bookAndPay(guest, listingId, day(20), day(22), { message });
      const res = await http()
        .post(`/host/reservations/${declined.bookingId}/decline`)
        .set('Cookie', host.cookie)
        .send({ reason: 'Nhà đang sửa' })
        .expect(200);
      expect(res.body).toMatchObject({ status: 'DECLINED', cancellationReason: 'Nhà đang sửa' });
      expect(await prisma.payment.findUniqueOrThrow({ where: { id: declined.paymentId } })).toMatchObject({
        status: 'VOIDED',
      });
      const [declinedNotice] = await notificationsOf(guest);
      expect(declinedNotice).toMatchObject({
        type: 'BOOKING_REQUEST_DECLINED',
        data: { reason: 'Nhà đang sửa' },
      });
      // Các đêm được nhả: đặt lại được
      await preview(guest, listingId, day(20), day(22)).expect(200);

      const withdrawn = await bookAndPay(guest, listingId, day(25), day(27), { message });
      const withdrawPreview = await http()
        .get(`/trips/${withdrawn.bookingId}/cancellation-preview`)
        .set('Cookie', guest.cookie)
        .expect(200);
      expect(withdrawPreview.body).toMatchObject({ kind: 'WITHDRAW', refundPercent: 100 });
      const cancelled = await http()
        .post(`/trips/${withdrawn.bookingId}/cancel`)
        .set('Cookie', guest.cookie)
        .send({})
        .expect(200);
      expect(cancelled.body).toMatchObject({ status: 'CANCELLED_BY_GUEST', canCancel: false });
      const [withdrawnNotice] = await notificationsOf(host);
      expect(withdrawnNotice).toMatchObject({
        type: 'BOOKING_CANCELLED',
        data: { cancelledBy: 'guest', withdrawn: true },
      });

      const unanswered = await bookAndPay(guest, listingId, day(30), day(32), { message });
      await prisma.booking.update({
        where: { id: unanswered.bookingId },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      // Host trả lời sau hạn: cũng hết hạn luôn
      const late = await http()
        .post(`/host/reservations/${unanswered.bookingId}/accept`)
        .set('Cookie', host.cookie)
        .expect(409);
      expect(late.body.error.code).toBe(ErrorCode.BOOKING_STATUS_CONFLICT);
      expect((await trip(guest, unanswered.bookingId)).status).toBe('EXPIRED');
      const [guestExpired] = await notificationsOf(guest);
      expect(guestExpired).toMatchObject({ type: 'BOOKING_REQUEST_EXPIRED', data: { audience: 'guest' } });

      // Cron
      const viaJob = await bookAndPay(guest, listingId, day(35), day(37), { message });
      await prisma.booking.update({
        where: { id: viaJob.bookingId },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      const result = await app.get(BookingsJobs).expireOverdue(new Date());
      expect(result.requests).toBeGreaterThanOrEqual(1);
      expect(await prisma.booking.findUniqueOrThrow({ where: { id: viaJob.bookingId } })).toMatchObject({
        status: 'EXPIRED',
        hostPayout: 0n,
      });
      expect(await prisma.payment.findUniqueOrThrow({ where: { id: viaJob.paymentId } })).toMatchObject({
        status: 'VOIDED',
      });
      expect(
        await prisma.auditLog.findFirst({
          where: { entityId: viaJob.bookingId, action: 'booking.expired' },
          select: { actorId: true, metadata: true },
        }),
      ).toEqual({ actorId: null, metadata: { stage: 'host_response' } });
      const cancelledTab = await http().get('/trips?tab=cancelled').set('Cookie', guest.cookie).expect(200);
      expect((cancelledTab.body as Paginated<TripListItem>).items).toHaveLength(4);
    });
  });

  describe('payment step', () => {
    it('retries a failed payment and releases dates that are abandoned or not paid in time', async () => {
      const host = await fx.user('pay-host');
      const guest = await fx.user('pay-guest');
      const other = await fx.user('pay-other');
      const listingId = await fx.listing(host.id, DA_LAT, { instantBook: true });

      const created = (await book(guest, listingId, day(20), day(22))).body as CreatedBooking;
      const failed = (await pay(guest, created.paymentId, 'FAILURE').expect(200)).body as MockPaymentSession;
      expect(failed).toMatchObject({
        status: 'FAILED',
        failureReason: 'card_declined',
        booking: { status: 'AWAITING_PAYMENT' },
      });
      const stale = await pay(guest, created.paymentId).expect(409);
      expect(stale.body.error.code).toBe(ErrorCode.PAYMENT_STATUS_CONFLICT);
      expect((await trip(guest, created.bookingId)).pendingPaymentId).toBe(created.paymentId);

      const retry = (
        await http()
          .post(`/bookings/${created.bookingId}/payment-attempts`)
          .set('Cookie', guest.cookie)
          .expect(201)
      ).body as CreatedBooking;
      expect(retry.paymentId).not.toBe(created.paymentId);
      const sameAgain = await http()
        .post(`/bookings/${created.bookingId}/payment-attempts`)
        .set('Cookie', guest.cookie)
        .expect(201);
      expect(sameAgain.body.paymentId).toBe(retry.paymentId);
      await http()
        .post(`/bookings/${created.bookingId}/payment-attempts`)
        .set('Cookie', other.cookie)
        .expect(404);
      await pay(guest, retry.paymentId).expect(200);
      expect((await trip(guest, created.bookingId)).status).toBe('CONFIRMED');

      // Quá hạn giữ lịch
      const late = (await book(guest, listingId, day(30), day(32))).body as CreatedBooking;
      await prisma.booking.update({
        where: { id: late.bookingId },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      const expired = await pay(guest, late.paymentId).expect(409);
      expect(expired.body.error.code).toBe(ErrorCode.BOOKING_PAYMENT_EXPIRED);
      expect((await trip(guest, late.bookingId)).status).toBe('EXPIRED');
      expect(await prisma.payment.findUniqueOrThrow({ where: { id: late.paymentId } })).toMatchObject({
        status: 'FAILED',
        failureReason: 'expired',
      });
      const retryLate = await http()
        .post(`/bookings/${late.bookingId}/payment-attempts`)
        .set('Cookie', guest.cookie)
        .expect(409);
      expect(retryLate.body.error.code).toBe(ErrorCode.BOOKING_PAYMENT_EXPIRED);

      // Bỏ ở cổng: lịch nhả ngay cho người khác
      const abandoned = (await book(other, listingId, day(30), day(32))).body as CreatedBooking;
      const cancelled = await http()
        .post(`/payments/mock/${abandoned.paymentId}/cancel`)
        .set('Cookie', other.cookie)
        .expect(200);
      expect(cancelled.body).toMatchObject({
        status: 'FAILED',
        booking: { status: 'EXPIRED', expiresAt: null },
      });
      await book(guest, listingId, day(30), day(32));

      // Khách quay lại trang đặt và bấm lại: booking dở trước đó được thay thế
      const again = (await book(guest, listingId, day(30), day(32))).body as CreatedBooking;
      expect(
        await prisma.booking.count({ where: { listingId, guestId: guest.id, status: 'AWAITING_PAYMENT' } }),
      ).toBe(1);

      // Cron hết hạn thanh toán
      await prisma.booking.update({
        where: { id: again.bookingId },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      const result = await app.get(BookingsJobs).expireOverdue(new Date());
      expect(result.payments).toBeGreaterThanOrEqual(1);
      expect((await trip(guest, again.bookingId)).status).toBe('EXPIRED');
      // Booking bỏ dở không hiện ở trang Chuyến đi
      const cancelledTab = await http().get('/trips?tab=cancelled').set('Cookie', guest.cookie).expect(200);
      expect((cancelledTab.body as Paginated<TripListItem>).items).toHaveLength(0);
    });

    it('blocks guests who cannot book yet', async () => {
      const host = await fx.user('gate-host');
      const listingId = await fx.listing(host.id, DA_LAT, { instantBook: true, maxGuests: 2 });

      const noEmail = await fx.user('gate-email', { emailVerified: false });
      expect(
        ((await preview(noEmail, listingId, day(20), day(21)).expect(200)).body as BookingPreview).guest,
      ).toMatchObject({ emailVerified: false });
      const emailBlocked = await book(noEmail, listingId, day(20), day(21), {}, 403);
      expect(emailBlocked.body.error.code).toBe(ErrorCode.EMAIL_NOT_VERIFIED);

      const noIdentity = await fx.user('gate-identity', { identityVerified: false });
      expect(
        ((await preview(noIdentity, listingId, day(20), day(21)).expect(200)).body as BookingPreview).guest,
      ).toEqual({
        emailVerified: true,
        identityVerified: false,
        identityStatus: 'NONE',
        identityRejectionReason: null,
      });
      const identityBlocked = await book(noIdentity, listingId, day(20), day(21), {}, 403);
      expect(identityBlocked.body.error.code).toBe(ErrorCode.IDENTITY_NOT_VERIFIED);

      const own = await preview(host, listingId, day(20), day(21)).expect(403);
      expect(own.body.error.code).toBe(ErrorCode.BOOKING_OWN_LISTING);
      const ownBooking = await http()
        .post('/bookings')
        .set('Cookie', host.cookie)
        .send({ listingId, checkIn: day(20), checkOut: day(21), guests: 1, expectedTotal: 1 })
        .expect(403);
      expect(ownBooking.body.error.code).toBe(ErrorCode.BOOKING_OWN_LISTING);

      const guest = await fx.user('gate-guest');
      const changed = await book(guest, listingId, day(20), day(21), { expectedTotal: 1 }, 409);
      expect(changed.body.error.code).toBe(ErrorCode.BOOKING_PRICE_CHANGED);
      const tooMany = await book(guest, listingId, day(20), day(21), { guests: 3 }, 400);
      expect(tooMany.body.error.code).toBe(ErrorCode.LISTING_GUESTS_EXCEEDED);
      await http()
        .get('/bookings/preview')
        .query({ listingId, checkIn: day(20), checkOut: day(21) })
        .expect(401);

      // Tối đa 3 booking chưa thanh toán cùng lúc
      const others = await Promise.all(
        [1, 2, 3].map(() => fx.listing(host.id, DA_LAT, { instantBook: true })),
      );
      for (const id of [listingId, ...others.slice(0, 2)]) {
        await book(guest, id, day(20), day(21));
      }
      const limited = await book(guest, others[2], day(20), day(21), {}, 409);
      expect(limited.body.error.code).toBe(ErrorCode.BOOKING_TOO_MANY_PENDING);
    });

    it('asks for a request when the host wants guests with a good track record', async () => {
      const host = await fx.user('track-host');
      const previousHost = await fx.user('track-prev-host');
      const guest = await fx.user('track-guest');
      const listingId = await fx.listing(host.id, DA_LAT, {
        instantBook: true,
        instantBookRequiresGoodTrackRecord: true,
      });
      const before = (await preview(guest, listingId, day(20), day(21)).expect(200)).body as BookingPreview;
      expect(before).toMatchObject({ mode: 'REQUEST', instantBookNeedsTrackRecord: true });

      const pastListing = await fx.listing(previousHost.id, DA_LAT);
      const pastBooking = await fx.booking(pastListing, previousHost.id, guest.id, day(-10), day(-8), {
        status: 'COMPLETED',
      });
      await prisma.review.create({
        data: {
          bookingId: pastBooking,
          type: 'HOST_TO_GUEST',
          authorId: previousHost.id,
          subjectId: guest.id,
          listingId: pastListing,
          overallRating: 5,
          comment: 'Khách tuyệt vời',
          publishedAt: new Date(),
        },
      });
      const after = (await preview(guest, listingId, day(20), day(21)).expect(200)).body as BookingPreview;
      expect(after).toMatchObject({ mode: 'INSTANT', instantBookNeedsTrackRecord: false });
    });
  });

  describe('cancellation', () => {
    it('refunds the guest by the policy and recomputes the host payout', async () => {
      const host = await fx.user('cx-host');
      const guest = await fx.user('cx-guest');
      const flexible = await fx.listing(host.id, DA_LAT, {
        instantBook: true,
        cancellationPolicy: 'FLEXIBLE',
      });
      const moderate = await fx.listing(host.id, DA_LAT, {
        instantBook: true,
        cancellationPolicy: 'MODERATE',
      });

      // Còn xa ngày nhận phòng: hoàn toàn bộ, host không nhận gì
      const early = await bookAndPay(guest, flexible, day(40), day(42));
      const earlyPreview = (
        await http()
          .get(`/trips/${early.bookingId}/cancellation-preview`)
          .set('Cookie', guest.cookie)
          .expect(200)
      ).body as CancellationPreview;
      expect(earlyPreview).toMatchObject({ kind: 'CANCEL', policy: 'FLEXIBLE', refundPercent: 100 });
      expect(earlyPreview.refundAmount).toBe(earlyPreview.total);
      const cancelled = (
        await http()
          .post(`/trips/${early.bookingId}/cancel`)
          .set('Cookie', guest.cookie)
          .send({ reason: 'Đổi kế hoạch' })
          .expect(200)
      ).body as TripDetail;
      expect(cancelled).toMatchObject({
        status: 'CANCELLED_BY_GUEST',
        cancellationReason: 'Đổi kế hoạch',
        address: null,
        money: { paid: earlyPreview.total, refunded: earlyPreview.total },
        price: { refundAmount: earlyPreview.total },
      });
      expect(await prisma.booking.findUniqueOrThrow({ where: { id: early.bookingId } })).toMatchObject({
        hostFeeAmount: 0n,
        hostPayout: 0n,
      });
      const [hostNotice] = await notificationsOf(host);
      expect(hostNotice).toMatchObject({
        type: 'BOOKING_CANCELLED',
        data: {
          audience: 'host',
          cancelledBy: 'guest',
          refundAmount: earlyPreview.total,
          reason: 'Đổi kế hoạch',
        },
      });
      expect(mailbox.assertSent({ to: guest.email, subject: /^Bạn đã hủy đặt phòng/ }).text).toContain(
        'Số tiền được hoàn theo chính sách hủy',
      );

      // Moderate, còn dưới 5 ngày: hoàn 50%, host nhận phần còn lại trừ phí
      const close = await bookAndPay(guest, moderate, day(2), day(4));
      const closePreview = (
        await http()
          .get(`/trips/${close.bookingId}/cancellation-preview`)
          .set('Cookie', guest.cookie)
          .expect(200)
      ).body as CancellationPreview;
      const refund = Math.round(closePreview.total / 2);
      expect(closePreview).toMatchObject({ refundPercent: 50, refundAmount: refund });
      await http().post(`/trips/${close.bookingId}/cancel`).set('Cookie', guest.cookie).send({}).expect(200);
      const fee = Math.round(((closePreview.total - refund) * 1500) / 10_000);
      const forHost = await reservation(host, close.bookingId);
      expect(forHost).toMatchObject({
        status: 'CANCELLED_BY_GUEST',
        hostFeeAmount: fee,
        hostPayout: closePreview.total - refund - fee,
        price: { refundAmount: refund },
      });
      const refunds = await prisma.refund.findMany({ where: { paymentId: close.paymentId } });
      expect(refunds).toEqual([
        expect.objectContaining({
          amount: BigInt(refund),
          status: 'SUCCEEDED',
          reason: 'guest_cancellation',
        }),
      ]);
    });

    it('refunds everything when the host cancels, and closes cancelling after check-in', async () => {
      const host = await fx.user('hx-host');
      const guest = await fx.user('hx-guest');
      const listingId = await fx.listing(host.id, DA_LAT, {
        instantBook: true,
        cancellationPolicy: 'STRICT',
      });

      const created = await bookAndPay(guest, listingId, day(45), day(47));
      const cancelled = await http()
        .post(`/host/reservations/${created.bookingId}/cancel`)
        .set('Cookie', host.cookie)
        .send({ reason: 'Ngập nước' })
        .expect(200);
      const total = (cancelled.body as ReservationDetail).price.total;
      expect(cancelled.body).toMatchObject({
        status: 'CANCELLED_BY_HOST',
        hostFeeAmount: 0,
        hostPayout: 0,
        price: { refundAmount: total },
        canCancel: false,
      });
      const [guestNotice] = await notificationsOf(guest);
      expect(guestNotice).toMatchObject({
        type: 'BOOKING_CANCELLED',
        data: { audience: 'guest', cancelledBy: 'host', refundAmount: total, reason: 'Ngập nước' },
      });
      expect(mailbox.assertSent({ to: guest.email, subject: /^Host đã hủy đặt phòng/ })).toBeTruthy();

      // Đang ở: quá giờ nhận phòng thì không hủy được
      const staying = await fx.booking(listingId, host.id, guest.id, day(-1), day(2));
      for (const call of [
        http().get(`/trips/${staying}/cancellation-preview`).set('Cookie', guest.cookie),
        http().post(`/trips/${staying}/cancel`).set('Cookie', guest.cookie).send({}),
        http().post(`/host/reservations/${staying}/cancel`).set('Cookie', host.cookie).send({}),
      ]) {
        const res = await call.expect(409);
        expect(res.body.error.code).toBe(ErrorCode.BOOKING_CANCEL_CLOSED);
      }
      const current = await http()
        .get('/host/reservations?tab=current')
        .set('Cookie', host.cookie)
        .expect(200);
      expect((current.body as Paginated<ReservationListItem>).items.map((item) => item.id)).toEqual([
        staying,
      ]);
    });
  });

  it('lets admins look up any booking with its payments and history', async () => {
    const host = await fx.user('adm-host');
    const guest = await fx.user('adm-guest');
    const admin = await fx.user('adm-admin', { role: 'ADMIN' });
    const listingId = await fx.listing(host.id, DA_LAT, { instantBook: true, title: 'Nhà tra cứu' });

    const created = (await book(guest, listingId, day(60), day(62))).body as CreatedBooking;
    await pay(guest, created.paymentId, 'FAILURE').expect(200);
    const retry = (
      await http()
        .post(`/bookings/${created.bookingId}/payment-attempts`)
        .set('Cookie', guest.cookie)
        .expect(201)
    ).body as CreatedBooking;
    await pay(guest, retry.paymentId).expect(200);
    await http().post(`/trips/${created.bookingId}/cancel`).set('Cookie', guest.cookie).send({}).expect(200);
    const abandoned = (await book(guest, listingId, day(70), day(71))).body as CreatedBooking;

    await http().get('/admin/bookings').set('Cookie', guest.cookie).expect(403);
    await http().get(`/admin/bookings/${created.bookingId}`).set('Cookie', host.cookie).expect(403);
    await http().get('/admin/bookings?cursor=abc').set('Cookie', admin.cookie).expect(400);

    const byCode = await http()
      .get('/admin/bookings')
      .query({ q: created.code.toLowerCase() })
      .set('Cookie', admin.cookie)
      .expect(200);
    expect((byCode.body as Paginated<AdminBookingListItem>).items).toEqual([
      expect.objectContaining({
        id: created.bookingId,
        status: 'CANCELLED_BY_GUEST',
        listing: { id: listingId, title: 'Nhà tra cứu' },
        guest: expect.objectContaining({ id: guest.id, email: guest.email }),
        host: expect.objectContaining({ id: host.id, email: host.email }),
      }),
    ]);
    // Cả booking bỏ dở ở cổng (chưa có submittedAt) cũng tra được
    const byEmail = await http()
      .get('/admin/bookings')
      .query({ q: guest.email.toUpperCase() })
      .set('Cookie', admin.cookie)
      .expect(200);
    expect(
      (byEmail.body as Paginated<AdminBookingListItem>).items.map((item) => [
        item.id,
        item.submittedAt === null,
      ]),
    ).toEqual([
      [abandoned.bookingId, true],
      [created.bookingId, false],
    ]);
    const awaiting = await http()
      .get('/admin/bookings')
      .query({ q: 'Nhà tra cứu', status: 'AWAITING_PAYMENT' })
      .set('Cookie', admin.cookie)
      .expect(200);
    expect((awaiting.body as Paginated<AdminBookingListItem>).items.map((item) => item.id)).toEqual([
      abandoned.bookingId,
    ]);

    const detail = (
      await http().get(`/admin/bookings/${created.bookingId}`).set('Cookie', admin.cookie).expect(200)
    ).body as AdminBookingDetail;
    expect(detail.payments.map((payment) => [payment.status, payment.refunds.length])).toEqual([
      ['FAILED', 0],
      ['CAPTURED', 1],
    ]);
    expect(detail.payments[1]).toMatchObject({
      provider: 'mock',
      providerRef: expect.stringMatching(/^mock_auth_/),
    });
    expect(detail.payments[1].refunds[0]).toMatchObject({ amount: detail.totalPrice, status: 'SUCCEEDED' });
    expect(detail).toMatchObject({ hostFeeBps: 1500, hostPayout: 0, payout: null });
    expect(detail.history.map((entry) => entry.action)).toEqual([
      'booking.cancelled_by_guest',
      'booking.confirmed',
      'booking.payment_failed',
      'booking.created',
    ]);
    expect(detail.history[0].actor).toMatchObject({ id: guest.id });
  });

  it('completes stays once check-out time has passed', async () => {
    const host = await fx.user('done-host');
    const guest = await fx.user('done-guest');
    const listingId = await fx.listing(host.id, DA_LAT);
    const finished = await fx.booking(listingId, host.id, guest.id, day(-4), day(-2));
    const upcoming = await fx.booking(listingId, host.id, guest.id, day(10), day(12));

    expect(await app.get(BookingsJobs).completeFinishedStays(new Date())).toBeGreaterThanOrEqual(1);
    expect(await prisma.booking.findUniqueOrThrow({ where: { id: finished } })).toMatchObject({
      status: 'COMPLETED',
    });
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: upcoming } })).status).toBe('CONFIRMED');
    const past = await http().get('/trips?tab=past').set('Cookie', guest.cookie).expect(200);
    expect((past.body as Paginated<TripListItem>).items.map((item) => item.id)).toEqual([finished]);
    const hostPast = await http().get('/host/reservations?tab=past').set('Cookie', host.cookie).expect(200);
    expect((hostPast.body as Paginated<ReservationListItem>).items.map((item) => item.id)).toEqual([
      finished,
    ]);
    expect(await reservation(host, upcoming)).toMatchObject({ guest: { completedTrips: 1 } });
  });

  describe('Conversation', () => {
    /** Tin nhắn của hội thoại, cũ nhất trước */
    async function thread(user: User, conversationId: string): Promise<MessageDto[]> {
      const res = await http()
        .get(`/conversations/${conversationId}/messages`)
        .set('Cookie', user.cookie)
        .expect(200);
      return (res.body as Paginated<MessageDto>).items.reverse();
    }

    function timeline(messages: MessageDto[]): string[] {
      return messages.map((message) =>
        message.type === 'SYSTEM' ? message.data.event : `${message.sender}: ${message.body}`,
      );
    }

    it('posts the guest message and the request, then the answer, after the questions asked before', async () => {
      const host = await fx.user('cv-host', { firstName: 'Minh' });
      const guest = await fx.user('cv-guest', { firstName: 'Khoa' });
      const listingId = await fx.listing(host.id, DA_LAT, { instantBook: false });

      const asked = (
        await http()
          .post('/conversations')
          .set('Cookie', guest.cookie)
          .send({ listingId, body: 'Nhà có bếp không?' })
          .expect(201)
      ).body as StartedConversation;
      await http()
        .post(`/conversations/${asked.conversationId}/messages`)
        .set('Cookie', host.cookie)
        .send({ body: 'Có bếp đầy đủ nhé.' })
        .expect(201);

      const created = await bookAndPay(guest, listingId, day(50), day(52), {
        message: 'Gia đình mình 2 người',
      });
      expect((await reservation(host, created.bookingId)).conversationId).toBe(asked.conversationId);
      expect((await trip(guest, created.bookingId)).conversationId).toBe(asked.conversationId);
      expect(timeline(await thread(host, asked.conversationId))).toEqual([
        'guest: Nhà có bếp không?',
        'host: Có bếp đầy đủ nhé.',
        'guest: Gia đình mình 2 người',
        'BOOKING_REQUESTED',
      ]);
      // Lời nhắn kèm yêu cầu không tạo thêm thông báo tin nhắn: đã có thông báo yêu cầu đặt phòng
      const [latest, ...older] = await notificationsOf(host);
      expect(latest.type).toBe('BOOKING_REQUEST_RECEIVED');
      expect(older.filter((notice) => notice.type === 'NEW_MESSAGE')).toHaveLength(1);

      const pending = (
        await http()
          .get('/conversations')
          .query({ role: 'host', filter: 'pending' })
          .set('Cookie', host.cookie)
          .expect(200)
      ).body as Paginated<ConversationListItem>;
      expect(pending.items).toEqual([
        expect.objectContaining({
          id: asked.conversationId,
          unread: true,
          stage: 'PENDING',
          booking: expect.objectContaining({ id: created.bookingId, status: 'PENDING_HOST_APPROVAL' }),
          lastMessage: expect.objectContaining({ type: 'SYSTEM', sender: null }),
        }),
      ]);
      expect(
        await prisma.hostResponse.findUniqueOrThrow({ where: { bookingId: created.bookingId } }),
      ).toMatchObject({
        kind: 'BOOKING_REQUEST',
        respondedAt: null,
      });

      await http()
        .post(`/host/reservations/${created.bookingId}/accept`)
        .set('Cookie', host.cookie)
        .expect(200);
      const [accepted] = (await thread(guest, asked.conversationId)).slice(-1);
      expect(accepted).toMatchObject({
        type: 'SYSTEM',
        bookingId: created.bookingId,
        data: {
          event: 'REQUEST_ACCEPTED',
          code: created.code,
          checkIn: day(50),
          checkOut: day(52),
          guestCount: 2,
        },
      });
      expect(
        (await prisma.hostResponse.findUniqueOrThrow({ where: { bookingId: created.bookingId } }))
          .respondedAt,
      ).not.toBeNull();
    });

    it('starts the conversation with the confirmation of an Instant Book, and records cancellations', async () => {
      const host = await fx.user('cv-instant-host');
      const guest = await fx.user('cv-instant-guest');
      const listingId = await fx.listing(host.id, DA_LAT, { instantBook: true });

      const created = await bookAndPay(guest, listingId, day(55), day(57));
      const { conversationId } = await trip(guest, created.bookingId);
      const [confirmed] = await thread(guest, conversationId!);
      expect(confirmed).toMatchObject({
        type: 'SYSTEM',
        sender: null,
        data: { event: 'BOOKING_CONFIRMED', code: created.code },
      });
      expect(confirmed.body).toContain(created.code);

      await http()
        .post(`/host/reservations/${created.bookingId}/cancel`)
        .set('Cookie', host.cookie)
        .send({ reason: 'Mất điện' })
        .expect(200);
      const second = await bookAndPay(guest, listingId, day(58), day(60));
      await http().post(`/trips/${second.bookingId}/cancel`).set('Cookie', guest.cookie).send({}).expect(200);
      const messages = await thread(host, conversationId!);
      expect(timeline(messages)).toEqual([
        'BOOKING_CONFIRMED',
        'CANCELLED_BY_HOST',
        'BOOKING_CONFIRMED',
        'CANCELLED_BY_GUEST',
      ]);
      expect(messages[1]).toMatchObject({ data: { reason: 'Mất điện', currency: 'VND' } });
    });

    it('records declines, withdrawals and expiries, leaving only answered requests answered', async () => {
      const host = await fx.user('cv-rq-host');
      const guest = await fx.user('cv-rq-guest');
      const listingId = await fx.listing(host.id, DA_LAT, { instantBook: false });
      const message = 'Cho mình đặt nhé';

      const declined = await bookAndPay(guest, listingId, day(60), day(62), { message });
      await http()
        .post(`/host/reservations/${declined.bookingId}/decline`)
        .set('Cookie', host.cookie)
        .send({ reason: 'Nhà đang sửa' })
        .expect(200);
      const withdrawn = await bookAndPay(guest, listingId, day(64), day(66), { message });
      await http()
        .post(`/trips/${withdrawn.bookingId}/cancel`)
        .set('Cookie', guest.cookie)
        .send({})
        .expect(200);
      const expired = await bookAndPay(guest, listingId, day(68), day(70), { message });
      await prisma.booking.update({
        where: { id: expired.bookingId },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      await app.get(BookingsJobs).expireOverdue(new Date());

      const { conversationId } = await trip(guest, declined.bookingId);
      const system = (await thread(guest, conversationId!)).filter((item) => item.type === 'SYSTEM');
      expect(system.map((item) => item.data?.event)).toEqual([
        'BOOKING_REQUESTED',
        'REQUEST_DECLINED',
        'BOOKING_REQUESTED',
        'REQUEST_WITHDRAWN',
        'BOOKING_REQUESTED',
        'REQUEST_EXPIRED',
      ]);
      expect(system[1].data).toMatchObject({ reason: 'Nhà đang sửa' });

      const responses = await prisma.hostResponse.findMany({ where: { conversationId: conversationId! } });
      const answered = (bookingId: string) =>
        responses.find((row) => row.bookingId === bookingId)?.respondedAt !== null;
      expect(answered(declined.bookingId)).toBe(true);
      expect(answered(withdrawn.bookingId)).toBe(false);
      expect(answered(expired.bookingId)).toBe(false);
    });

    it('keeps one conversation when the guest pays and writes at the same time', async () => {
      const host = await fx.user('cv-race-host');
      const guest = await fx.user('cv-race-guest');
      const listingId = await fx.listing(host.id, DA_LAT, { instantBook: true });
      const created = (await book(guest, listingId, day(72), day(74))).body as CreatedBooking;

      await Promise.all([
        pay(guest, created.paymentId).expect(200),
        http()
          .post('/conversations')
          .set('Cookie', guest.cookie)
          .send({ listingId, body: 'Xin chào' })
          .expect(201),
      ]);
      expect(await prisma.conversation.count({ where: { listingId, guestId: guest.id } })).toBe(1);
      const { conversationId } = await trip(guest, created.bookingId);
      expect(timeline(await thread(guest, conversationId!)).sort()).toEqual([
        'BOOKING_CONFIRMED',
        'guest: Xin chào',
      ]);
    });
  });
});
