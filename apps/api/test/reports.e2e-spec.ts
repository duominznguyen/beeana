import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  ErrorCode,
  type AdminReportDetail,
  type AdminReportListItem,
  type ListingReviews,
  type MessageDto,
  type Paginated,
  type StartedConversation,
  type TripDetail,
} from '@beeana/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { GuestFixtures, day } from './fixtures.js';
import { createTestApp } from './helpers.js';

type User = { id: string; email: string; cookie: string };

const VUNG_TAU = { lat: 10.346, lng: 107.0843 };

describe('Reports (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let fx: GuestFixtures;

  let host: User;
  let guest: User;
  let guest2: User;
  let stranger: User;
  let admin: User;
  let listingId: string;
  /** Bài host viết về khách (để khách báo cáo) */
  let hostReviewId: string;
  /** Bài 1 sao của khách thứ hai về host */
  let lowReviewId: string;
  let lowBookingId: string;
  let conversationId: string;
  let guestMessageId: string;
  let hostMessageId: string;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    fx = new GuestFixtures(app);

    host = await fx.user('rp-host', { firstName: 'Hùng' });
    guest = await fx.user('rp-guest');
    guest2 = await fx.user('rp-guest2');
    stranger = await fx.user('rp-stranger');
    admin = await fx.user('rp-admin', { role: 'ADMIN' });
    listingId = await fx.listing(host.id, VUNG_TAU, { title: 'Nhà gần biển Bãi Sau' });

    const completed = { status: 'COMPLETED' as const, completedAt: new Date(), reviewDeadlineAt: new Date() };
    const goodBookingId = await fx.booking(listingId, host.id, guest.id, day(-20), day(-18), completed);
    lowBookingId = await fx.booking(listingId, host.id, guest2.id, day(-15), day(-13), completed);
    const guestReview = (bookingId: string, author: User, rating: number, comment: string) =>
      prisma.review.create({
        data: {
          bookingId,
          type: 'GUEST_TO_HOST',
          authorId: author.id,
          subjectId: host.id,
          listingId,
          overallRating: rating,
          cleanlinessRating: rating,
          accuracyRating: rating,
          communicationRating: rating,
          locationRating: rating,
          checkInRating: rating,
          valueRating: rating,
          comment,
          publishedAt: new Date(),
        },
      });
    await guestReview(goodBookingId, guest, 5, 'Rất sạch sẽ, chủ nhà dễ thương.');
    lowReviewId = (await guestReview(lowBookingId, guest2, 1, 'Nội dung xúc phạm chủ nhà.')).id;
    hostReviewId = (
      await prisma.review.create({
        data: {
          bookingId: goodBookingId,
          type: 'HOST_TO_GUEST',
          authorId: host.id,
          subjectId: guest.id,
          listingId,
          overallRating: 4,
          comment: 'Khách lịch sự.',
          publishedAt: new Date(),
        },
      })
    ).id;
    await prisma.listing.update({ where: { id: listingId }, data: { ratingAvg: 3, reviewCount: 2 } });

    const started = (
      await http()
        .post('/conversations')
        .set('Cookie', guest.cookie)
        .send({ listingId, body: 'Chào anh, nhà còn trống cuối tuần không?' })
        .expect(201)
    ).body as StartedConversation;
    conversationId = started.conversationId;
    guestMessageId = started.message.id;
    hostMessageId = (
      (
        await http()
          .post(`/conversations/${conversationId}/messages`)
          .set('Cookie', host.cookie)
          .send({ body: 'Chuyển khoản riêng cho tôi để được giảm giá nhé.' })
          .expect(201)
      ).body as MessageDto
    ).id;
  });

  afterAll(async () => {
    await fx.cleanup();
    await app.close();
  });

  function http() {
    return request(app.getHttpServer());
  }

  function report(user: User, body: object) {
    return http().post('/reports').set('Cookie', user.cookie).send(body);
  }

  async function reportId(user: User, body: object): Promise<string> {
    return ((await report(user, body).expect(201)).body as { id: string }).id;
  }

  async function messages(user: User): Promise<MessageDto[]> {
    const res = await http()
      .get(`/conversations/${conversationId}/messages`)
      .set('Cookie', user.cookie)
      .expect(200);
    return (res.body as Paginated<MessageDto>).items;
  }

  it('lets people report what they can see, once at a time, but not themselves', async () => {
    await http().post('/reports').send({ targetType: 'USER', targetId: host.id, reason: 'SPAM' }).expect(401);

    await reportId(guest, { targetType: 'LISTING', targetId: listingId, reason: 'INACCURATE_LISTING' });
    const again = await report(guest, { targetType: 'LISTING', targetId: listingId, reason: 'SCAM' }).expect(
      409,
    );
    expect(again.body.error.code).toBe(ErrorCode.REPORT_ALREADY_OPEN);
    const own = await report(host, { targetType: 'LISTING', targetId: listingId, reason: 'SCAM' }).expect(
      400,
    );
    expect(own.body.error.code).toBe(ErrorCode.REPORT_OWN_CONTENT);

    await report(guest, { targetType: 'USER', targetId: guest.id, reason: 'SPAM' }).expect(400);
    await report(guest, { targetType: 'REVIEW', targetId: hostReviewId, reason: 'HARASSMENT' }).expect(201);
    await report(host, { targetType: 'REVIEW', targetId: hostReviewId, reason: 'SPAM' }).expect(400);

    await report(stranger, { targetType: 'MESSAGE', targetId: hostMessageId, reason: 'SCAM' }).expect(404);
    await report(guest, { targetType: 'MESSAGE', targetId: guestMessageId, reason: 'SPAM' }).expect(400);

    const noDetails = await report(guest, {
      targetType: 'MESSAGE',
      targetId: hostMessageId,
      reason: 'OTHER',
    }).expect(400);
    expect(noDetails.body.error.issues).toEqual([{ path: 'details', message: 'required' }]);
    await report(guest, {
      targetType: 'MESSAGE',
      targetId: hostMessageId,
      reason: 'INACCURATE_LISTING',
    }).expect(400);
    await report(guest, {
      targetType: 'LISTING',
      targetId: '0190a3c4-0000-7000-8000-000000000000',
      reason: 'SCAM',
    }).expect(404);
  });

  it('puts reports in the admin queue and dismisses every open report of the same target', async () => {
    await reportId(stranger, {
      targetType: 'LISTING',
      targetId: listingId,
      reason: 'SCAM',
      details: 'Ảnh không thật',
    });
    await http().get('/admin/reports').set('Cookie', guest.cookie).expect(403);

    const queue = (
      await http()
        .get('/admin/reports?status=OPEN&targetType=LISTING&limit=100')
        .set('Cookie', admin.cookie)
        .expect(200)
    ).body as Paginated<AdminReportListItem>;
    const mine = queue.items.filter((item) => item.targetId === listingId);
    expect(mine).toHaveLength(2);
    expect(mine[0]).toMatchObject({
      targetType: 'LISTING',
      targetLabel: 'Nhà gần biển Bãi Sau',
      openReportsOnTarget: 2,
      reporter: { id: guest.id },
    });

    const dismissed = (
      await http().post(`/admin/reports/${mine[0].id}/dismiss`).set('Cookie', admin.cookie).expect(200)
    ).body as AdminReportDetail;
    expect(dismissed).toMatchObject({
      status: 'DISMISSED',
      action: null,
      resolver: { id: admin.id },
      openReportsOnTarget: 0,
      owner: { id: host.id },
      target: { type: 'LISTING', listing: { id: listingId, status: 'PUBLISHED' } },
      otherReports: [
        expect.objectContaining({
          status: 'DISMISSED',
          reporter: expect.objectContaining({ id: stranger.id }),
        }),
      ],
      history: [
        expect.objectContaining({
          action: 'report.dismissed',
          actor: expect.objectContaining({ id: admin.id }),
        }),
      ],
    });
    const twice = await http()
      .post(`/admin/reports/${mine[1].id}/dismiss`)
      .set('Cookie', admin.cookie)
      .expect(409);
    expect(twice.body.error.code).toBe(ErrorCode.REPORT_ALREADY_RESOLVED);
    // Đã xử lý thì báo cáo lại được
    await reportId(guest, { targetType: 'LISTING', targetId: listingId, reason: 'SCAM' });
  });

  it('hides a review from the listing and its rating, keeps it for its author, and restores it', async () => {
    const id = await reportId(host, {
      targetType: 'REVIEW',
      targetId: lowReviewId,
      reason: 'INAPPROPRIATE_CONTENT',
    });
    await http()
      .post(`/admin/reports/${id}/hide-content`)
      .set('Cookie', admin.cookie)
      .send({ reason: '' })
      .expect(400);
    const hidden = (
      await http()
        .post(`/admin/reports/${id}/hide-content`)
        .set('Cookie', admin.cookie)
        .send({ reason: 'Xúc phạm cá nhân' })
        .expect(200)
    ).body as AdminReportDetail;
    expect(hidden).toMatchObject({
      status: 'ACTIONED',
      action: 'CONTENT_HIDDEN',
      resolutionNote: 'Xúc phạm cá nhân',
      target: { type: 'REVIEW', review: { id: lowReviewId, hiddenAt: expect.any(String) } },
    });

    const reviews = (await http().get(`/listings/${listingId}/reviews`).expect(200)).body as ListingReviews;
    expect(reviews.items.map((review) => review.id)).not.toContain(lowReviewId);
    expect(reviews).toMatchObject({ ratingAvg: 5, reviewCount: 1 });
    const trip = (await http().get(`/trips/${lowBookingId}`).set('Cookie', guest2.cookie).expect(200))
      .body as TripDetail;
    expect(trip.review.mine).toMatchObject({
      id: lowReviewId,
      hidden: true,
      comment: 'Nội dung xúc phạm chủ nhà.',
    });
    await http()
      .post(`/host/reviews/${lowReviewId}/response`)
      .set('Cookie', host.cookie)
      .send({ response: 'Cảm ơn bạn.' })
      .expect(404);
    await report(guest, { targetType: 'REVIEW', targetId: lowReviewId, reason: 'SPAM' }).expect(404);

    await http().post(`/admin/reviews/${lowReviewId}/restore`).set('Cookie', admin.cookie).expect(204);
    await http().post(`/admin/reviews/${lowReviewId}/restore`).set('Cookie', admin.cookie).expect(404);
    const restored = (await http().get(`/listings/${listingId}/reviews`).expect(200)).body as ListingReviews;
    expect(restored).toMatchObject({ ratingAvg: 3, reviewCount: 2 });
    // Lịch sử của báo cáo có cả thao tác trên đánh giá sau khi bị báo cáo
    const detail = (await http().get(`/admin/reports/${id}`).set('Cookie', admin.cookie).expect(200))
      .body as AdminReportDetail;
    const [latest, ...earlier] = detail.history.map((entry) => entry.action);
    expect(latest).toBe('review.restored');
    // Hai dòng ghi trong cùng giao dịch, có thể cùng mili giây nên không so thứ tự
    expect(earlier.sort()).toEqual(['report.content_hidden', 'review.hidden']);
  });

  it('hides a message for both people in the conversation and shows it again', async () => {
    const id = await reportId(guest, { targetType: 'MESSAGE', targetId: hostMessageId, reason: 'SCAM' });
    const hidden = (
      await http()
        .post(`/admin/reports/${id}/hide-content`)
        .set('Cookie', admin.cookie)
        .send({ reason: 'Lừa chuyển khoản ngoài nền tảng' })
        .expect(200)
    ).body as AdminReportDetail;
    expect(hidden.target).toMatchObject({
      type: 'MESSAGE',
      message: { body: 'Chuyển khoản riêng cho tôi để được giảm giá nhé.', sender: { id: host.id } },
    });
    for (const user of [guest, host]) {
      expect((await messages(user)).find((message) => message.id === hostMessageId)).toMatchObject({
        hidden: true,
        body: '',
      });
    }

    await http().post(`/admin/messages/${hostMessageId}/restore`).set('Cookie', admin.cookie).expect(204);
    expect((await messages(guest)).find((message) => message.id === hostMessageId)).toMatchObject({
      hidden: false,
      body: 'Chuyển khoản riêng cho tôi để được giảm giá nhé.',
    });
  });

  it('suspends the owner of reported content, but never an admin', async () => {
    const userReport = await reportId(guest, { targetType: 'USER', targetId: host.id, reason: 'SCAM' });
    const noContent = await http()
      .post(`/admin/reports/${userReport}/hide-content`)
      .set('Cookie', admin.cookie)
      .send({ reason: 'Không áp dụng' })
      .expect(409);
    expect(noContent.body.error.code).toBe(ErrorCode.REPORT_ACTION_UNAVAILABLE);

    const adminReport = await reportId(guest, {
      targetType: 'USER',
      targetId: admin.id,
      reason: 'HARASSMENT',
    });
    const notAdmin = await http()
      .post(`/admin/reports/${adminReport}/suspend-user`)
      .set('Cookie', admin.cookie)
      .send({ reason: 'Quấy rối' })
      .expect(409);
    expect(notAdmin.body.error.code).toBe(ErrorCode.REPORT_ACTION_UNAVAILABLE);

    // Khóa chủ của tin nhắn bị báo cáo: báo cáo user và báo cáo tin nhắn là hai đối tượng khác nhau
    const messageReport = await reportId(guest, {
      targetType: 'MESSAGE',
      targetId: hostMessageId,
      reason: 'SCAM',
    });
    const suspended = (
      await http()
        .post(`/admin/reports/${messageReport}/suspend-user`)
        .set('Cookie', admin.cookie)
        .send({ reason: 'Lừa đảo nhiều lần' })
        .expect(200)
    ).body as AdminReportDetail;
    expect(suspended).toMatchObject({
      status: 'ACTIONED',
      action: 'USER_SUSPENDED',
      owner: { status: 'SUSPENDED' },
    });
    await http().get('/me').set('Cookie', host.cookie).expect(401);
    // Báo cáo user vẫn mở; khóa lần nữa không lỗi dù user đã bị khóa
    await http()
      .post(`/admin/reports/${userReport}/suspend-user`)
      .set('Cookie', admin.cookie)
      .send({ reason: 'Đã khóa' })
      .expect(200);
    const audits = await prisma.auditLog.findMany({
      where: { entityType: 'User', entityId: host.id, action: 'user.suspended' },
    });
    expect(audits).toHaveLength(1);
  });
});
