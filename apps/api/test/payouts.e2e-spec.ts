import { InMemoryMailTransport } from '@nestjs/mail';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  ErrorCode,
  zonedInstant,
  type HostEarnings,
  type NotificationDto,
  type Paginated,
  type PayoutDto,
  type PayoutMethodDto,
} from '@beeana/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PayoutsService } from '../src/payouts/payouts.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { GuestFixtures, day } from './fixtures.js';
import { createTestApp } from './helpers.js';

type User = { id: string; email: string; cookie: string };

const NHA_TRANG = { lat: 12.2388, lng: 109.1967 };
const HOUR_MS = 60 * 60 * 1000;

const vietcombank = {
  bankName: 'Vietcombank',
  accountHolderName: 'TRAN THI LAN',
  accountNumber: '0123 4567 89',
};

describe('Payouts (e2e)', () => {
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
  const processDue = (now = new Date()) => app.get(PayoutsService).processDue(now);

  async function earnings(host: User): Promise<HostEarnings> {
    return (await http().get('/host/earnings').set('Cookie', host.cookie).expect(200)).body as HostEarnings;
  }

  function addMethod(host: User, body: object = vietcombank) {
    return http().post('/host/payout-methods').set('Cookie', host.cookie).send(body);
  }

  it('holds a due payout until the host adds a payout method, then pays it once', async () => {
    const host = await fx.user('po-host', { firstName: 'Lan' });
    const guest = await fx.user('po-guest');
    const listingId = await fx.listing(host.id, NHA_TRANG);
    const stayed = await fx.booking(listingId, host.id, guest.id, day(-3), day(1));
    const later = await fx.booking(listingId, host.id, guest.id, day(10), day(12));

    const before = await earnings(host);
    expect(before.hasPayoutMethod).toBe(false);
    expect(before.upcoming.map((item) => [item.bookingId, item.held])).toEqual([
      [stayed, true],
      [later, false],
    ]);
    expect(before.upcoming[1].expectedAt).toBe(
      new Date(zonedInstant(day(10), '14:00', 'Asia/Ho_Chi_Minh').getTime() + 24 * HOUR_MS).toISOString(),
    );

    await processDue();
    const held = await prisma.payout.findUniqueOrThrow({ where: { bookingId: stayed } });
    expect(held).toMatchObject({ status: 'SCHEDULED', amount: 850_000n, paidAt: null });
    expect(held.scheduledAt).toEqual(
      new Date(zonedInstant(day(-3), '14:00', 'Asia/Ho_Chi_Minh').getTime() + 24 * HOUR_MS),
    );
    expect(await prisma.payout.count({ where: { bookingId: later } })).toBe(0);
    expect((await earnings(host)).totals).toMatchObject({ paid: 0, upcoming: 1_700_000, held: 850_000 });

    const method = (await addMethod(host).expect(201)).body as PayoutMethodDto;
    expect(method).toMatchObject({ bankName: 'Vietcombank', accountLast4: '6789', isDefault: true });
    // Chỉ 4 số cuối được lưu
    const stored = await prisma.payoutMethod.findUniqueOrThrow({ where: { id: method.id } });
    expect(JSON.stringify(stored)).not.toContain('0123456789');

    const paid = await prisma.payout.findUniqueOrThrow({ where: { bookingId: stayed } });
    expect(paid).toMatchObject({
      status: 'PAID',
      payoutMethodId: method.id,
      bankName: 'Vietcombank',
      accountLast4: '6789',
    });
    const notifications = (await http().get('/notifications').set('Cookie', host.cookie).expect(200))
      .body as Paginated<NotificationDto>;
    expect(notifications.items[0]).toMatchObject({
      type: 'PAYOUT_PAID',
      data: { bookingId: stayed, amount: 850_000, accountLast4: '6789' },
    });
    expect(
      mailbox.assertSent({ to: host.email, subject: /^Đã chuyển/ }).link('/vi/host/earnings'),
    ).toBeTruthy();

    const history = (await http().get('/host/payouts').set('Cookie', host.cookie).expect(200))
      .body as Paginated<PayoutDto>;
    expect(history.items).toEqual([
      expect.objectContaining({
        status: 'PAID',
        amount: 850_000,
        booking: expect.objectContaining({ id: stayed, checkIn: day(-3) }),
        listing: { id: listingId, title: expect.any(String) },
        method: { bankName: 'Vietcombank', accountLast4: '6789' },
      }),
    ]);

    const after = await earnings(host);
    expect(after).toMatchObject({
      hasPayoutMethod: true,
      totals: { paid: 850_000, upcoming: 850_000, held: 0 },
      byListing: [expect.objectContaining({ listing: expect.objectContaining({ id: listingId }) })],
    });
    expect(after.upcoming.map((item) => item.bookingId)).toEqual([later]);

    // Chạy lại không chi trùng
    await processDue();
    expect(await prisma.payout.count({ where: { bookingId: stayed } })).toBe(1);
    const history2 = await prisma.auditLog.count({ where: { entityId: stayed, action: 'payout.paid' } });
    expect(history2).toBe(1);
  });

  it('pays what the host keeps when a guest cancels, and nothing when the host cancels', async () => {
    const host = await fx.user('po-cancel-host');
    const guest = await fx.user('po-cancel-guest');
    await addMethod(host).expect(201);
    const first = await fx.listing(host.id, NHA_TRANG);
    const second = await fx.listing(host.id, NHA_TRANG);
    const byGuest = await fx.booking(first, host.id, guest.id, day(-3), day(-1), {
      status: 'CANCELLED_BY_GUEST',
      refundAmount: 500_000n,
      hostFeeAmount: 75_000n,
      hostPayout: 425_000n,
    });
    const byHost = await fx.booking(second, host.id, guest.id, day(-3), day(-1), {
      status: 'CANCELLED_BY_HOST',
      refundAmount: 1_000_000n,
      hostFeeAmount: 0n,
      hostPayout: 0n,
    });
    const tomorrow = await fx.booking(second, host.id, guest.id, day(1), day(3));

    await processDue();
    expect(await prisma.payout.findUnique({ where: { bookingId: byGuest } })).toMatchObject({
      status: 'PAID',
      amount: 425_000n,
    });
    expect(await prisma.payout.findUnique({ where: { bookingId: byHost } })).toBeNull();
    expect(await prisma.payout.findUnique({ where: { bookingId: tomorrow } })).toBeNull();
  });

  it('keeps exactly one default payout method', async () => {
    const host = await fx.user('po-methods-host');
    const other = await fx.user('po-methods-other');
    const first = (await addMethod(host).expect(201)).body as PayoutMethodDto;
    const second = (
      await addMethod(host, {
        bankName: 'Techcombank',
        accountHolderName: 'TRAN THI LAN',
        accountNumber: '19031234',
      }).expect(201)
    ).body as PayoutMethodDto;
    expect(second).toMatchObject({ isDefault: false, accountLast4: '1234' });

    const switched = (
      await http().post(`/host/payout-methods/${second.id}/default`).set('Cookie', host.cookie).expect(200)
    ).body as PayoutMethodDto[];
    expect(switched.map((method) => [method.id, method.isDefault])).toEqual([
      [second.id, true],
      [first.id, false],
    ]);

    const remaining = (
      await http().delete(`/host/payout-methods/${second.id}`).set('Cookie', host.cookie).expect(200)
    ).body as PayoutMethodDto[];
    expect(remaining).toEqual([expect.objectContaining({ id: first.id, isDefault: true })]);

    // Người khác không thấy, không sửa được
    await http().post(`/host/payout-methods/${first.id}/default`).set('Cookie', other.cookie).expect(404);
    await http().delete(`/host/payout-methods/${first.id}`).set('Cookie', other.cookie).expect(404);
    expect((await http().get('/host/payout-methods').set('Cookie', other.cookie).expect(200)).body).toEqual(
      [],
    );

    const invalid = await addMethod(host, { ...vietcombank, accountNumber: '12-ab' }).expect(400);
    expect(invalid.body.error.issues).toEqual([{ path: 'accountNumber', message: 'accountNumberInvalid' }]);

    for (let index = 0; index < 4; index += 1) {
      await addMethod(host, { ...vietcombank, accountNumber: `99990000${index}` }).expect(201);
    }
    const limit = await addMethod(host).expect(409);
    expect(limit.body.error.code).toBe(ErrorCode.PAYOUT_METHOD_LIMIT);
  });
});
