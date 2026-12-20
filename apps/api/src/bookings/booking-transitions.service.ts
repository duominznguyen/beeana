import { HttpStatus, Injectable } from '@nestjs/common';
import { ErrorCode, addDays, toDate, toDay, zonedInstant } from '@beeana/shared';
import { AppException } from '../common/errors/app.exception.js';
import type { Booking, Notification, Payment, Prisma } from '../generated/prisma/client.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PaymentsService } from '../payments/payments.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { bookingEvents, notifiableInclude } from './booking-notifications.js';
import {
  auditBooking,
  bookingStatusConflict,
  ensureBookingStatus,
  lockBooking,
  type BookingParty,
} from './booking-records.js';
import { bookingInstants, firstNightPrice } from './booking.mapper.js';
import { hostEarnings, refundFor, type RefundOutcome } from './cancellation.js';
import { DEFAULT_CHECK_OUT_TIME } from './stay-times.js';

type Tx = Prisma.TransactionClient;

/** Số booking mỗi lượt cron xử lý; còn thì lượt sau làm tiếp */
const JOB_BATCH = 100;

/** Lý do ghi vào Payment khi lần thanh toán đang chờ bị bỏ */
export type AbandonReason = 'expired' | 'cancelled' | 'superseded';

const transitionInclude = {
  ...notifiableInclude,
  listing: { select: { title: true, timezone: true, checkInStartTime: true, checkOutTime: true } },
  payments: { orderBy: { id: 'desc' } },
} satisfies Prisma.BookingInclude;

type TransitionBooking = Prisma.BookingGetPayload<{ include: typeof transitionInclude }>;

/** Kết quả một transaction: thông báo gửi sau commit, và lỗi (nếu có) báo sau khi đã ghi thay đổi */
interface TransitionResult {
  notifications: Notification[];
  error?: AppException;
}

/**
 * Các chuyển trạng thái sau khi khách đã qua cổng thanh toán: host trả lời yêu cầu, khách hoặc host
 * hủy, và các việc của cron (hết hạn, hoàn tất). Mỗi thao tác khóa dòng booking trước khi đọc
 * (booking-records.ts), ghi tiền qua PaymentsService, ghi lịch sử và thông báo trong cùng transaction.
 */
@Injectable()
export class BookingTransitionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
    private readonly notifications: NotificationsService,
    private readonly settings: SettingsService,
  ) {}

  // Host

  async accept(hostId: string, id: string, now = new Date()): Promise<void> {
    await this.run(async (tx) => {
      const booking = await this.lockAndLoad(tx, id, { hostId }, ['PENDING_HOST_APPROVAL'], 'accept');
      if (this.overdue(booking, now)) {
        return { notifications: await this.expireRequest(tx, booking, now), error: this.requestExpired() };
      }
      await this.payments.capture(tx, this.paymentIn(booking, 'AUTHORIZED'), now);
      await tx.booking.update({
        where: { id },
        data: { status: 'CONFIRMED', confirmedAt: now, expiresAt: null },
      });
      await auditBooking(tx, hostId, 'booking.accepted', id);
      return {
        notifications: await this.notifications.create(
          tx,
          bookingEvents(booking, 'BOOKING_REQUEST_ACCEPTED', ['guest']),
        ),
      };
    });
  }

  async decline(hostId: string, id: string, reason: string | null, now = new Date()): Promise<void> {
    await this.run(async (tx) => {
      const booking = await this.lockAndLoad(tx, id, { hostId }, ['PENDING_HOST_APPROVAL'], 'decline');
      if (this.overdue(booking, now)) {
        return { notifications: await this.expireRequest(tx, booking, now), error: this.requestExpired() };
      }
      await this.payments.void(tx, this.paymentIn(booking, 'AUTHORIZED'), now);
      await tx.booking.update({
        where: { id },
        data: {
          status: 'DECLINED',
          declinedAt: now,
          cancellationReason: reason,
          expiresAt: null,
          hostFeeAmount: 0n,
          hostPayout: 0n,
        },
      });
      await auditBooking(tx, hostId, 'booking.declined', id, { reason });
      return {
        notifications: await this.notifications.create(
          tx,
          bookingEvents(booking, 'BOOKING_REQUEST_DECLINED', ['guest'], { reason }),
        ),
      };
    });
  }

  /** Host hủy booking đã xác nhận (trước giờ nhận phòng): khách được hoàn 100% */
  async cancelByHost(hostId: string, id: string, reason: string | null, now = new Date()): Promise<void> {
    await this.run(async (tx) => {
      const booking = await this.lockAndLoad(tx, id, { hostId }, ['CONFIRMED'], 'cancel');
      this.ensureBeforeCheckIn(booking, now);
      const refundAmount = booking.totalPrice;
      if (refundAmount > 0n) {
        await this.payments.refund(
          tx,
          this.paymentIn(booking, 'CAPTURED'),
          refundAmount,
          'host_cancellation',
          now,
        );
      }
      await tx.booking.update({
        where: { id },
        data: {
          status: 'CANCELLED_BY_HOST',
          cancelledAt: now,
          cancellationReason: reason,
          refundAmount,
          hostFeeAmount: 0n,
          hostPayout: 0n,
        },
      });
      await auditBooking(tx, hostId, 'booking.cancelled_by_host', id, {
        reason,
        refundAmount: Number(refundAmount),
      });
      return {
        notifications: await this.notifications.create(
          tx,
          bookingEvents(booking, 'BOOKING_CANCELLED', ['guest', 'host'], {
            cancelledBy: 'host',
            currency: booking.currency,
            refundAmount: Number(refundAmount),
            reason,
          }),
        ),
      };
    });
  }

  // Khách

  /**
   * Khách hủy: yêu cầu còn chờ host thì rút (nhả khoản giữ), booking đã xác nhận thì hủy và hoàn
   * theo chính sách. Sau giờ nhận phòng không hủy được.
   */
  async cancelByGuest(guestId: string, id: string, reason: string | null, now = new Date()): Promise<void> {
    await this.run(async (tx) => {
      const booking = await this.lockAndLoad(
        tx,
        id,
        { guestId },
        ['PENDING_HOST_APPROVAL', 'CONFIRMED'],
        'cancel',
      );
      if (booking.status === 'PENDING_HOST_APPROVAL') {
        if (this.overdue(booking, now)) {
          return { notifications: await this.expireRequest(tx, booking, now), error: this.requestExpired() };
        }
        return { notifications: await this.withdraw(tx, booking, reason, now) };
      }

      this.ensureBeforeCheckIn(booking, now);
      const outcome = (await this.refundOutcome(booking, now))!;
      const refundAmount = BigInt(outcome.refundAmount);
      if (refundAmount > 0n) {
        await this.payments.refund(
          tx,
          this.paymentIn(booking, 'CAPTURED'),
          refundAmount,
          'guest_cancellation',
          now,
        );
      }
      const earnings = hostEarnings(Number(booking.totalPrice), outcome.refundAmount, booking.hostFeeBps);
      await tx.booking.update({
        where: { id },
        data: {
          status: 'CANCELLED_BY_GUEST',
          cancelledAt: now,
          cancellationReason: reason,
          refundAmount,
          hostFeeAmount: BigInt(earnings.hostFeeAmount),
          hostPayout: BigInt(earnings.hostPayout),
        },
      });
      await auditBooking(tx, guestId, 'booking.cancelled_by_guest', id, {
        reason,
        refundAmount: outcome.refundAmount,
        refundPercent: outcome.refundPercent,
        excludesFirstNight: outcome.excludesFirstNight,
      });
      return {
        notifications: await this.notifications.create(
          tx,
          bookingEvents(booking, 'BOOKING_CANCELLED', ['guest', 'host'], {
            cancelledBy: 'guest',
            currency: booking.currency,
            refundAmount: outcome.refundAmount,
            reason,
          }),
        ),
      };
    });
  }

  /** Mức hoàn nếu khách hủy lúc `now` (null khi đã tới giờ nhận phòng) */
  async refundOutcome(
    booking: Booking & {
      listing: { timezone: string; checkInStartTime: string | null; checkOutTime: string | null };
    },
    now: Date,
  ): Promise<RefundOutcome | null> {
    const policies = await this.settings.get('cancellation.policies');
    return refundFor(this.refundInput(booking), policies[booking.cancellationPolicy], now);
  }

  refundInput(
    booking: Booking & {
      listing: { timezone: string; checkInStartTime: string | null; checkOutTime: string | null };
    },
  ) {
    return {
      total: Number(booking.totalPrice),
      subtotal: Number(booking.subtotal),
      firstNightPrice: firstNightPrice(booking),
      checkInAt: bookingInstants(booking, booking.listing).checkInAt,
      bookedAt: booking.submittedAt ?? booking.createdAt,
    };
  }

  // Hệ thống

  /**
   * Bỏ booking còn chờ thanh toán: hết hạn giữ lịch, khách hủy ở cổng, hoặc khách đặt lại.
   * Lần thanh toán đang chờ thành thất bại, lịch được nhả. Không gửi thông báo: khách chưa hoàn tất đặt.
   * Nơi gọi đã khóa booking.
   */
  async abandonPayment(
    tx: Tx,
    booking: Pick<Booking, 'id'>,
    actorId: string | null,
    reason: AbandonReason,
    now: Date,
  ): Promise<void> {
    const pending = await tx.payment.findMany({ where: { bookingId: booking.id, status: 'PENDING' } });
    for (const payment of pending) {
      await this.payments.fail(tx, payment, reason, now);
    }
    await tx.booking.update({
      where: { id: booking.id },
      data: { status: 'EXPIRED', hostFeeAmount: 0n, hostPayout: 0n },
    });
    await auditBooking(tx, actorId, 'booking.expired', booking.id, { stage: 'payment', reason });
  }

  /** Cron: booking quá hạn thanh toán */
  async expireOverduePayments(now = new Date()): Promise<number> {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "Booking"
        WHERE "status" = 'AWAITING_PAYMENT' AND "expiresAt" <= ${now}
        ORDER BY "expiresAt" LIMIT ${JOB_BATCH}
        FOR UPDATE SKIP LOCKED`;
      for (const row of rows) {
        await this.abandonPayment(tx, row, null, 'expired', now);
      }
      return rows.length;
    });
  }

  /** Cron: yêu cầu đặt phòng host chưa trả lời kịp */
  async expireOverdueRequests(now = new Date()): Promise<number> {
    let count = 0;
    await this.run(async (tx) => {
      const rows = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "Booking"
        WHERE "status" = 'PENDING_HOST_APPROVAL' AND "expiresAt" <= ${now}
        ORDER BY "expiresAt" LIMIT ${JOB_BATCH}
        FOR UPDATE SKIP LOCKED`;
      const notifications: Notification[] = [];
      for (const row of rows) {
        notifications.push(...(await this.expireRequest(tx, await this.load(tx, row.id), now)));
      }
      count = rows.length;
      return { notifications };
    });
    return count;
  }

  /** Cron: booking đã qua giờ trả phòng (theo giờ địa phương của listing) thành COMPLETED */
  async completeFinishedStays(now = new Date()): Promise<number> {
    // Lấy dư một ngày cho các múi giờ đi trước UTC, rồi lọc chính xác theo giờ trả phòng
    const cutoff = toDate(addDays(toDay(now), 1));
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        { id: string; checkOut: Date; timezone: string; checkOutTime: string | null }[]
      >`
        SELECT b."id", b."checkOut", l."timezone", l."checkOutTime"
        FROM "Booking" b JOIN "Listing" l ON l."id" = b."listingId"
        WHERE b."status" = 'CONFIRMED' AND b."checkOut" <= ${cutoff}
        ORDER BY b."checkOut" LIMIT ${JOB_BATCH}
        FOR UPDATE OF b SKIP LOCKED`;
      const due = rows
        .filter(
          (row) =>
            zonedInstant(toDay(row.checkOut), row.checkOutTime ?? DEFAULT_CHECK_OUT_TIME, row.timezone) <=
            now,
        )
        .map((row) => row.id);
      if (due.length === 0) {
        return 0;
      }
      await tx.booking.updateMany({
        where: { id: { in: due }, status: 'CONFIRMED' },
        data: { status: 'COMPLETED', completedAt: now },
      });
      await tx.auditLog.createMany({
        data: due.map((id) => ({
          actorId: null,
          action: 'booking.completed',
          entityType: 'Booking',
          entityId: id,
          metadata: {},
        })),
      });
      return due.length;
    });
  }

  // Nội bộ

  private async run(work: (tx: Tx) => Promise<TransitionResult>): Promise<void> {
    const result = await this.prisma.$transaction(work);
    await this.notifications.dispatch(result.notifications);
    if (result.error) {
      throw result.error;
    }
  }

  private load(tx: Tx, id: string): Promise<TransitionBooking> {
    return tx.booking.findUniqueOrThrow({ where: { id }, include: transitionInclude });
  }

  private async lockAndLoad(
    tx: Tx,
    id: string,
    party: BookingParty,
    allowed: Booking['status'][],
    action: string,
  ): Promise<TransitionBooking> {
    const status = await lockBooking(tx, id, party);
    ensureBookingStatus(status, allowed, action);
    return this.load(tx, id);
  }

  /** Yêu cầu đã quá hạn trả lời nhưng cron chưa kịp xử lý */
  private overdue(booking: Booking, now: Date): boolean {
    return booking.expiresAt !== null && booking.expiresAt <= now;
  }

  private requestExpired(): AppException {
    return bookingStatusConflict('EXPIRED', 'answer');
  }

  private ensureBeforeCheckIn(booking: TransitionBooking, now: Date): void {
    if (bookingInstants(booking, booking.listing).checkInAt <= now) {
      throw new AppException(
        ErrorCode.BOOKING_CANCEL_CLOSED,
        'Bookings cannot be cancelled once check-in time has passed',
        HttpStatus.CONFLICT,
      );
    }
  }

  private paymentIn(booking: TransitionBooking, status: Payment['status']): Payment {
    const payment = booking.payments.find((candidate) => candidate.status === status);
    if (!payment) {
      throw new AppException(
        ErrorCode.PAYMENT_STATUS_CONFLICT,
        `Booking ${booking.id} has no ${status} payment`,
        HttpStatus.CONFLICT,
      );
    }
    return payment;
  }

  private async withdraw(tx: Tx, booking: TransitionBooking, reason: string | null, now: Date) {
    await this.payments.void(tx, this.paymentIn(booking, 'AUTHORIZED'), now);
    await tx.booking.update({
      where: { id: booking.id },
      data: {
        status: 'CANCELLED_BY_GUEST',
        cancelledAt: now,
        cancellationReason: reason,
        expiresAt: null,
        hostFeeAmount: 0n,
        hostPayout: 0n,
      },
    });
    await auditBooking(tx, booking.guestId, 'booking.withdrawn', booking.id, { reason });
    return this.notifications.create(
      tx,
      bookingEvents(booking, 'BOOKING_CANCELLED', ['guest', 'host'], {
        cancelledBy: 'guest',
        withdrawn: true,
        reason,
      }),
    );
  }

  private async expireRequest(tx: Tx, booking: TransitionBooking, now: Date): Promise<Notification[]> {
    await this.payments.void(tx, this.paymentIn(booking, 'AUTHORIZED'), now);
    await tx.booking.update({
      where: { id: booking.id },
      data: { status: 'EXPIRED', hostFeeAmount: 0n, hostPayout: 0n },
    });
    await auditBooking(tx, null, 'booking.expired', booking.id, { stage: 'host_response' });
    return this.notifications.create(
      tx,
      bookingEvents(booking, 'BOOKING_REQUEST_EXPIRED', ['guest', 'host']),
    );
  }
}
