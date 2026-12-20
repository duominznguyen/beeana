import { AppException } from '../common/errors/app.exception.js';
import type { Payment, Prisma } from '../generated/prisma/client.js';
import { MockPaymentProvider } from './mock-payment.provider.js';
import { PaymentsService } from './payments.service.js';

const now = new Date('2027-01-04T07:00:00Z');

const payment = (overrides: Partial<Payment> = {}): Payment => ({
  id: 'pay-1',
  bookingId: 'booking-1',
  provider: 'mock',
  providerRef: null,
  amount: 2_700_000n,
  currency: 'VND',
  status: 'PENDING',
  authorizedAt: null,
  capturedAt: null,
  voidedAt: null,
  failedAt: null,
  failureReason: null,
  createdAt: now,
  updatedAt: now,
  ...overrides,
});

/** Transaction giả: update trả về bản ghi đã gộp dữ liệu mới */
function fakeTx() {
  return {
    payment: {
      create: vi.fn(),
      update: vi.fn(async ({ data }: { data: Partial<Payment> }) => ({ ...payment(), ...data })),
    },
    refund: { create: vi.fn(async ({ data }: { data: unknown }) => data) },
  };
}

describe('PaymentsService', () => {
  const provider = new MockPaymentProvider();
  const service = new PaymentsService(provider);

  it('Instant Book: thành công là giữ và thu tiền ngay', async () => {
    const tx = fakeTx();
    const result = await service.succeed(tx as unknown as Prisma.TransactionClient, payment(), true, now);
    expect(result.status).toBe('CAPTURED');
    expect(result.providerRef).toMatch(/^mock_auth_/);
    expect(result.capturedAt).toEqual(now);
  });

  it('Request to Book: thành công chỉ giữ tiền', async () => {
    const tx = fakeTx();
    const result = await service.succeed(tx as unknown as Prisma.TransactionClient, payment(), false, now);
    expect(result.status).toBe('AUTHORIZED');
    expect(result.capturedAt).toBeNull();
  });

  it('không xử lý lại lần thanh toán đã xong', async () => {
    const tx = fakeTx();
    await expect(
      service.succeed(tx as unknown as Prisma.TransactionClient, payment({ status: 'FAILED' }), true, now),
    ).rejects.toBeInstanceOf(AppException);
    expect(tx.payment.update).not.toHaveBeenCalled();
  });

  it('chỉ thu hoặc nhả khoản đang giữ', async () => {
    const tx = fakeTx() as unknown as Prisma.TransactionClient;
    await expect(service.capture(tx, payment({ status: 'PENDING' }), now)).rejects.toBeInstanceOf(AppException);
    await expect(service.void(tx, payment({ status: 'CAPTURED' }), now)).rejects.toBeInstanceOf(AppException);
    const held = payment({ status: 'AUTHORIZED', providerRef: 'mock_auth_x' });
    expect((await service.void(tx, held, now)).status).toBe('VOIDED');
  });

  it('hoàn tiền ghi một dòng Refund đã xử lý, không vượt quá số đã thu', async () => {
    const tx = fakeTx();
    const captured = payment({ status: 'CAPTURED', providerRef: 'mock_auth_x' });
    await service.refund(tx as unknown as Prisma.TransactionClient, captured, 1_350_000n, 'Khách hủy', now);
    expect(tx.refund.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ amount: 1_350_000n, status: 'SUCCEEDED', processedAt: now }),
    });
    await expect(
      service.refund(tx as unknown as Prisma.TransactionClient, captured, 3_000_000n, 'quá số đã thu', now),
    ).rejects.toThrow(RangeError);
  });
});
