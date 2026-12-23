import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  ErrorCode,
  type AdminSettings,
  type CancellationPreview,
  type CancellationRule,
  type PublicSettings,
  type TripDetail,
} from '@beeana/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { GuestFixtures, day } from './fixtures.js';
import { createTestApp } from './helpers.js';

const DA_LAT = { lat: 11.9404, lng: 108.4583 };

/*
 * Cấu hình là dữ liệu dùng chung của database dev, các file e2e khác chạy song song đọc nó:
 * test chỉ lưu lại đúng giá trị đang có, còn giá trị sai thì bị từ chối trước khi ghi.
 */
describe('Admin settings (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let fx: GuestFixtures;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    fx = new GuestFixtures(app);
  });

  afterAll(async () => {
    await fx.cleanup();
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  it('is only for admins', async () => {
    const user = await fx.user('set-user');
    await http().get('/admin/settings').expect(401);
    await http().get('/admin/settings').set('Cookie', user.cookie).expect(403);
    await http()
      .put('/admin/settings')
      .set('Cookie', user.cookie)
      .send({ key: 'review.windowDays', value: 14 })
      .expect(403);
  });

  it('rejects values out of range and cancellation rules in the wrong order', async () => {
    const admin = await fx.user('set-admin', { role: 'ADMIN' });
    const fee = await http()
      .put('/admin/settings')
      .set('Cookie', admin.cookie)
      .send({ key: 'booking.hostFeeBps', value: 6000 })
      .expect(400);
    expect(fee.body.error.code).toBe(ErrorCode.VALIDATION_FAILED);
    expect(fee.body.error.issues).toEqual([
      expect.objectContaining({ path: 'value', message: 'outOfRange' }),
    ]);

    const current = (await http().get('/admin/settings').set('Cookie', admin.cookie).expect(200))
      .body as AdminSettings;
    const policies = current['cancellation.policies'].value;
    const wrongOrder = {
      ...policies,
      MODERATE: {
        tiers: [
          { minHoursBeforeCheckIn: 24, refundPercent: 100 },
          { minHoursBeforeCheckIn: 48, refundPercent: 50 },
        ],
      },
    };
    const order = await http()
      .put('/admin/settings')
      .set('Cookie', admin.cookie)
      .send({ key: 'cancellation.policies', value: wrongOrder })
      .expect(400);
    expect(order.body.error.issues).toEqual(
      expect.arrayContaining([
        { path: 'value.MODERATE.tiers.1.minHoursBeforeCheckIn', message: 'cancellationTierOrder' },
        { path: 'value.MODERATE.tiers.1.minHoursBeforeCheckIn', message: 'cancellationLastTier' },
      ]),
    );
    await http()
      .put('/admin/settings')
      .set('Cookie', admin.cookie)
      .send({ key: 'booking.paymentWindowMinutes', value: 15 })
      .expect(400);
  });

  it('saves a setting, records who changed it and what it was, and shows it publicly', async () => {
    const admin = await fx.user('set-admin', { role: 'ADMIN', firstName: 'Quản' });
    const before = (await http().get('/admin/settings').set('Cookie', admin.cookie).expect(200))
      .body as AdminSettings;
    const windowDays = before['review.windowDays'].value;
    const policies = before['cancellation.policies'].value;

    const saved = (
      await http()
        .put('/admin/settings')
        .set('Cookie', admin.cookie)
        .send({ key: 'review.windowDays', value: windowDays })
        .expect(200)
    ).body as AdminSettings;
    expect(saved['review.windowDays']).toMatchObject({
      value: windowDays,
      updatedBy: { id: admin.id, firstName: 'Quản' },
    });
    await http()
      .put('/admin/settings')
      .set('Cookie', admin.cookie)
      .send({ key: 'cancellation.policies', value: policies })
      .expect(200);

    const audits = await prisma.auditLog.findMany({
      where: { actorId: admin.id, action: 'setting.updated' },
      orderBy: { createdAt: 'asc' },
    });
    expect(audits.map((audit) => [audit.entityType, audit.entityId])).toEqual([
      ['SystemSetting', 'review.windowDays'],
      ['SystemSetting', 'cancellation.policies'],
    ]);
    expect(audits[0].metadata).toEqual({ from: windowDays, to: windowDays });

    const publicSettings = (await http().get('/settings/public').expect(200)).body as PublicSettings;
    expect(publicSettings).toMatchObject({
      reviewWindowDays: windowDays,
      requestResponseHours: before['booking.requestResponseHours'].value,
      hostFeeBps: before['booking.hostFeeBps'].value,
      cancellationPolicies: policies,
    });
  });

  it('refunds by the rule frozen on the booking, not the current one', async () => {
    const host = await fx.user('set-host');
    const guest = await fx.user('set-guest');
    const listingId = await fx.listing(host.id, DA_LAT, { cancellationPolicy: 'STRICT' });
    // Strict hiện hành không hoàn gì khi hủy 3 ngày trước; quy tắc chốt lúc đặt (giả sử cũ hơn) hoàn 100%
    const frozen: CancellationRule = { tiers: [{ minHoursBeforeCheckIn: 0, refundPercent: 100 }] };
    const bookingId = await fx.booking(listingId, host.id, guest.id, day(3), day(5), {
      cancellationPolicy: 'STRICT',
      cancellationRule: frozen,
      submittedAt: new Date(Date.now() - 30 * 24 * 3600_000),
    });

    const trip = (await http().get(`/trips/${bookingId}`).set('Cookie', guest.cookie).expect(200))
      .body as TripDetail;
    expect(trip).toMatchObject({ cancellationPolicy: 'STRICT', cancellationRule: frozen });

    const preview = (
      await http().get(`/trips/${bookingId}/cancellation-preview`).set('Cookie', guest.cookie).expect(200)
    ).body as CancellationPreview;
    expect(preview).toMatchObject({ kind: 'CANCEL', refundPercent: 100, refundAmount: 1_000_000 });
    expect(preview.schedule).toEqual([expect.objectContaining({ refundPercent: 100 })]);

    // Trang chỗ ở và trang đặt phòng vẫn hiện quy tắc hiện hành
    const publicSettings = (await http().get('/settings/public').expect(200)).body as PublicSettings;
    const detail = await http().get(`/listings/${listingId}`).expect(200);
    expect(detail.body.cancellationRule).toEqual(publicSettings.cancellationPolicies.STRICT);
  });
});
