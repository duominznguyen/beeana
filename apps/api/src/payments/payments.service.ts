import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ErrorCode } from '@beeana/shared';
import { AppException } from '../common/errors/app.exception.js';
import type { Payment, PaymentStatus, Prisma } from '../generated/prisma/client.js';
import { PAYMENT_PROVIDER, type PaymentProvider } from './payment-provider.js';

type Tx = Prisma.TransactionClient;

/**
 * Ghi các lần thanh toán và hoàn tiền của booking. Mọi method chạy trong transaction của booking
 * (đã khóa dòng booking), gọi cổng thanh toán rồi ghi kết quả.
 *
 * Cổng giả lập không có I/O nên gọi ngay trong transaction được. Với cổng thật, lời gọi ra ngoài
 * nên chuyển sang sau commit (outbox) và dùng khóa idempotency để không thu tiền hai lần.
 */
@Injectable()
export class PaymentsService {
  constructor(@Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider) {}

  /** Lần thanh toán mới, khách sắp sang cổng */
  start(tx: Tx, booking: { id: string; totalPrice: bigint; currency: string }): Promise<Payment> {
    return tx.payment.create({
      data: {
        bookingId: booking.id,
        provider: this.provider.name,
        amount: booking.totalPrice,
        currency: booking.currency,
      },
    });
  }

  /** Cổng báo thành công: giữ tiền, và thu luôn khi `capture` (Instant Book) */
  async succeed(tx: Tx, payment: Payment, capture: boolean, now: Date): Promise<Payment> {
    this.assertStatus(payment, 'PENDING');
    const { providerRef } = await this.provider.authorize({
      amount: payment.amount,
      currency: payment.currency,
      reference: payment.id,
    });
    if (capture) {
      await this.provider.capture(providerRef, payment.amount);
    }
    return tx.payment.update({
      where: { id: payment.id },
      data: {
        providerRef,
        status: capture ? 'CAPTURED' : 'AUTHORIZED',
        authorizedAt: now,
        capturedAt: capture ? now : null,
      },
    });
  }

  /** Cổng báo thất bại, hoặc khách bỏ cổng / hết hạn giữ lịch */
  fail(tx: Tx, payment: Payment, reason: string, now: Date): Promise<Payment> {
    this.assertStatus(payment, 'PENDING');
    return tx.payment.update({
      where: { id: payment.id },
      data: { status: 'FAILED', failedAt: now, failureReason: reason },
    });
  }

  /** Host chấp nhận yêu cầu: thu khoản đã giữ */
  async capture(tx: Tx, payment: Payment, now: Date): Promise<Payment> {
    this.assertStatus(payment, 'AUTHORIZED');
    await this.provider.capture(payment.providerRef!, payment.amount);
    return tx.payment.update({ where: { id: payment.id }, data: { status: 'CAPTURED', capturedAt: now } });
  }

  /** Yêu cầu bị từ chối, hết hạn hoặc khách rút: trả lại khoản đã giữ */
  async void(tx: Tx, payment: Payment, now: Date): Promise<Payment> {
    this.assertStatus(payment, 'AUTHORIZED');
    await this.provider.void(payment.providerRef!);
    return tx.payment.update({ where: { id: payment.id }, data: { status: 'VOIDED', voidedAt: now } });
  }

  /** Hoàn một phần hoặc toàn bộ khoản đã thu */
  async refund(tx: Tx, payment: Payment, amount: bigint, reason: string, now: Date): Promise<void> {
    this.assertStatus(payment, 'CAPTURED');
    if (amount <= 0n || amount > payment.amount) {
      throw new RangeError(`Refund amount ${amount} is outside 1..${payment.amount}`);
    }
    const { providerRef } = await this.provider.refund(payment.providerRef!, amount);
    await tx.refund.create({
      data: {
        paymentId: payment.id,
        amount,
        currency: payment.currency,
        status: 'SUCCEEDED',
        reason,
        providerRef,
        processedAt: now,
      },
    });
  }

  private assertStatus(payment: Payment, expected: PaymentStatus): void {
    if (payment.status !== expected) {
      throw new AppException(
        ErrorCode.PAYMENT_STATUS_CONFLICT,
        `Payment is ${payment.status}, expected ${expected}`,
        HttpStatus.CONFLICT,
      );
    }
  }
}
