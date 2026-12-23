import type { NestExpressApplication } from '@nestjs/platform-express';
import { type AdminDashboard, type AuditLogItem, type Paginated } from '@beeana/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GuestFixtures, day } from './fixtures.js';
import { createTestApp } from './helpers.js';

const CAN_THO = { lat: 10.0452, lng: 105.7469 };

/** Database dev dùng chung: số liệu tổng quan chỉ được kiểm "ít nhất bằng" phần dữ liệu test tạo ra */
describe('Admin dashboard and audit log (e2e)', () => {
  let app: NestExpressApplication;
  let fx: GuestFixtures;

  beforeAll(async () => {
    app = await createTestApp();
    fx = new GuestFixtures(app);
  });

  afterAll(async () => {
    await fx.cleanup();
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  async function dashboard(cookie: string, checkInDay: string): Promise<AdminDashboard> {
    const res = await http()
      .get(`/admin/dashboard?year=${checkInDay.slice(0, 4)}`)
      .set('Cookie', cookie)
      .expect(200);
    return res.body as AdminDashboard;
  }

  it('is only for admins', async () => {
    const user = await fx.user('ad-user');
    await http().get('/admin/dashboard').set('Cookie', user.cookie).expect(403);
    await http().get('/admin/audit-logs').set('Cookie', user.cookie).expect(403);
  });

  it('counts users, listings, bookings and splits fee revenue into collected and expected', async () => {
    const admin = await fx.user('ad-admin', { role: 'ADMIN' });
    const host = await fx.user('ad-host');
    const guest = await fx.user('ad-guest');
    const listingId = await fx.listing(host.id, CAN_THO);
    const past = day(-1);
    const future = day(1);
    await fx.booking(listingId, host.id, guest.id, past, day(0), { hostFeeAmount: 150_000n });
    await fx.booking(listingId, host.id, guest.id, future, day(2), { hostFeeAmount: 90_000n });
    // Chưa xác nhận (đang chờ host): không tính
    await fx.booking(listingId, host.id, guest.id, day(5), day(6), {
      status: 'PENDING_HOST_APPROVAL',
      confirmedAt: null,
      hostFeeAmount: 1_000_000_000n,
    });

    const pastYear = await dashboard(admin.cookie, past);
    expect(pastYear.users.total).toBeGreaterThanOrEqual(4);
    expect(pastYear.users.newLast30Days).toBeGreaterThanOrEqual(4);
    expect(pastYear.listings.published).toBeGreaterThanOrEqual(1);
    expect(pastYear.bookings.total).toBeGreaterThanOrEqual(2);
    expect(pastYear.bookings.confirmedLast30Days).toBeGreaterThanOrEqual(2);
    expect(pastYear.revenue.months).toHaveLength(12);
    const pastMonth = pastYear.revenue.months[Number(past.slice(5, 7)) - 1];
    expect(pastMonth.collected).toBeGreaterThanOrEqual(150_000);
    expect(pastYear.revenue.years).toContain(Number(past.slice(0, 4)));

    const futureYear = await dashboard(admin.cookie, future);
    const futureMonth = futureYear.revenue.months[Number(future.slice(5, 7)) - 1];
    expect(futureMonth.expected).toBeGreaterThanOrEqual(90_000);
    expect(futureMonth.expected).toBeLessThan(1_000_000_000);

    await http().get('/admin/dashboard?year=1999').set('Cookie', admin.cookie).expect(400);
  });

  it('lists audit entries newest first and filters them', async () => {
    const admin = await fx.user('ad-admin', { role: 'ADMIN' });
    const target = await fx.user('ad-target');
    await http()
      .post(`/admin/users/${target.id}/suspend`)
      .set('Cookie', admin.cookie)
      .send({ reason: 'Spam' })
      .expect(200);
    await http().post(`/admin/users/${target.id}/unsuspend`).set('Cookie', admin.cookie).expect(200);

    const page = async (query: string) =>
      (await http().get(`/admin/audit-logs?${query}`).set('Cookie', admin.cookie).expect(200))
        .body as Paginated<AuditLogItem>;

    const all = await page(`entityType=User&entityId=${target.id}`);
    expect(all.items.map((item) => item.action)).toEqual(['user.unsuspended', 'user.suspended']);
    expect(all.items[1]).toMatchObject({
      entityType: 'User',
      entityId: target.id,
      actor: { id: admin.id, email: admin.email },
      metadata: { reason: 'Spam' },
    });

    const first = await page(`actorId=${admin.id}&limit=1`);
    expect(first.items.map((item) => item.action)).toEqual(['user.unsuspended']);
    const second = await page(`actorId=${admin.id}&limit=1&cursor=${first.nextCursor}`);
    expect(second.items.map((item) => item.action)).toEqual(['user.suspended']);

    expect((await page(`action=user.suspended&actorId=${admin.id}`)).items).toHaveLength(1);
    expect((await page(`actorId=${admin.id}&from=${day(0)}&to=${day(0)}`)).items).toHaveLength(2);
    expect((await page(`actorId=${admin.id}&from=${day(1)}`)).items).toHaveLength(0);
    await http().get('/admin/audit-logs?action=user.deleted').set('Cookie', admin.cookie).expect(400);
    await http()
      .get(`/admin/audit-logs?from=${day(1)}&to=${day(0)}`)
      .set('Cookie', admin.cookie)
      .expect(400);
  });
});
