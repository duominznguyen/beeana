import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import {
  BOOKING_MAX_UNPAID_PER_GUEST,
  ErrorCode,
  toDate,
  toDay,
  type BookingMode,
  type BookingPreview,
  type BookingPreviewQuery,
  type CreatedBooking,
  type MockPaymentSession,
  type createBookingSchema,
  type mockPaymentOutcomeSchema,
} from '@beeana/shared';
import type { z } from 'zod';
import { AppException } from '../common/errors/app.exception.js';
import type { BookingStatus, Prisma } from '../generated/prisma/client.js';
import { lockListing } from '../listings/listing-locks.js';
import { assertStayBookable } from '../listings/listing-availability.js';
import { PUBLIC_LISTING_WHERE } from '../listings/public-listing.mapper.js';
import { PaymentsService } from '../payments/payments.service.js';
import { PricingService } from '../pricing/pricing.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PUBLIC_REVIEW_WHERE } from '../reviews/review-visibility.js';
import { SettingsService } from '../settings/settings.service.js';
import { generateBookingCode } from './booking-code.js';
import { BookingEvents, noEffects, type BookingEffects } from './booking-events.js';
import { notifiableInclude } from './booking-notifications.js';
import {
  auditBooking,
  bookingStatusConflict,
  isOverlapViolation,
  lockBooking,
  paymentExpired,
} from './booking-records.js';
import { BookingTransitionsService } from './booking-transitions.service.js';
import { BookingMapper, bookingListingSelect, profileSelect } from './booking.mapper.js';
import { hostEarnings, refundSchedule } from './cancellation.js';
import { stayInstants } from './stay-times.js';

type Tx = Prisma.TransactionClient;
type Db = Tx | PrismaService;
type CreateBookingData = z.output<typeof createBookingSchema>;
type MockPaymentOutcome = z.output<typeof mockPaymentOutcomeSchema>['outcome'];

/** Lý do ghi vào Payment khi khách bấm "Mô phỏng thất bại" trên cổng giả lập */
export const MOCK_DECLINE_REASON = 'card_declined';

const checkoutListingSelect = {
  ...bookingListingSelect,
  hostId: true,
  maxGuests: true,
  minNights: true,
  maxNights: true,
  instantBook: true,
  instantBookRequiresGoodTrackRecord: true,
  cancellationPolicy: true,
  currency: true,
  host: { select: profileSelect },
} satisfies Prisma.ListingSelect;

type CheckoutListing = Prisma.ListingGetPayload<{ select: typeof checkoutListingSelect }>;

const sessionInclude = {
  booking: { include: { listing: { select: { title: true } } } },
} satisfies Prisma.PaymentInclude;

type SessionPayment = Prisma.PaymentGetPayload<{ include: typeof sessionInclude }>;

/**
 * Đặt phòng phía khách (G4, G5): trang đặt, tạo booking giữ lịch, và cổng thanh toán giả lập.
 *
 * Tạo booking khóa dòng listing (cùng khóa với lúc host sửa lịch), nên hai khách đặt trùng đêm
 * chạy tuần tự: người sau thấy lịch đã kín. Ràng buộc "Booking_no_overlap" là lưới an toàn cuối.
 */
@Injectable()
export class BookingCheckoutService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingService,
    private readonly payments: PaymentsService,
    private readonly events: BookingEvents,
    private readonly settings: SettingsService,
    private readonly transitions: BookingTransitionsService,
    private readonly mapper: BookingMapper,
  ) {}

  async preview(userId: string, query: BookingPreviewQuery, now = new Date()): Promise<BookingPreview> {
    const listing = await this.publicListing(this.prisma, query.listingId);
    if (listing.hostId === userId) {
      throw this.ownListing();
    }
    await assertStayBookable(this.prisma, listing, query, { guestId: userId, now });
    const [quote, mode, user, identity, policies, paymentWindowMinutes, requestResponseHours] =
      await Promise.all([
        this.pricing.quote(this.prisma, listing.id, query.checkIn, query.checkOut),
        this.mode(this.prisma, listing, userId),
        this.prisma.user.findUniqueOrThrow({
          where: { id: userId },
          select: { emailVerifiedAt: true, identityVerifiedAt: true },
        }),
        this.prisma.identityVerification.findFirst({
          where: { userId },
          orderBy: { createdAt: 'desc' },
          select: { status: true, rejectionReason: true },
        }),
        this.settings.get('cancellation.policies'),
        this.settings.get('booking.paymentWindowMinutes'),
        this.settings.get('booking.requestResponseHours'),
      ]);
    const { checkInAt, checkOutAt } = stayInstants(listing, query.checkIn, query.checkOut);
    const schedule = refundSchedule(
      {
        total: quote.total,
        subtotal: quote.subtotal,
        firstNightPrice: quote.nightlyRates[0]?.price ?? 0,
        checkInAt,
        bookedAt: now,
      },
      policies[listing.cancellationPolicy],
      now,
    );
    return {
      listing: {
        ...this.mapper.listingSummary(listing),
        ...this.mapper.houseRules(listing),
        maxGuests: listing.maxGuests,
        cancellationPolicy: listing.cancellationPolicy,
        cancellationRule: policies[listing.cancellationPolicy],
      },
      host: this.mapper.profile(listing.host),
      quote,
      guests: query.guests,
      mode: mode.mode,
      instantBookNeedsTrackRecord: mode.needsTrackRecord,
      guest: {
        emailVerified: user.emailVerifiedAt !== null,
        identityVerified: user.identityVerifiedAt !== null,
        identityStatus: identity?.status ?? 'NONE',
        identityRejectionReason: identity?.status === 'REJECTED' ? identity.rejectionReason : null,
      },
      checkInAt: checkInAt.toISOString(),
      checkOutAt: checkOutAt.toISOString(),
      refundSchedule: schedule.map((period) => ({
        until: period.until.toISOString(),
        refundPercent: period.refundPercent,
        excludesFirstNight: period.excludesFirstNight,
        refundAmount: period.refundAmount,
      })),
      paymentWindowMinutes,
      requestResponseHours,
    };
  }

  /** Bấm nút cuối: giữ lịch (AWAITING_PAYMENT) và mở một lần thanh toán để chuyển sang cổng */
  async create(guestId: string, input: CreateBookingData, now = new Date()): Promise<CreatedBooking> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        if (!(await lockListing(tx, input.listingId))) {
          throw new NotFoundException();
        }
        const listing = await this.publicListing(tx, input.listingId);
        if (listing.hostId === guestId) {
          throw this.ownListing();
        }
        const guest = await tx.user.findUniqueOrThrow({
          where: { id: guestId },
          select: { emailVerifiedAt: true, identityVerifiedAt: true },
        });
        if (!guest.emailVerifiedAt) {
          throw new AppException(
            ErrorCode.EMAIL_NOT_VERIFIED,
            'Verify your email before booking',
            HttpStatus.FORBIDDEN,
          );
        }
        if (!guest.identityVerifiedAt) {
          throw new AppException(
            ErrorCode.IDENTITY_NOT_VERIFIED,
            'Verify your identity before booking',
            HttpStatus.FORBIDDEN,
          );
        }

        await this.releaseUnpaid(tx, guestId, listing.id, now);
        const unpaid = await tx.booking.count({ where: { guestId, status: 'AWAITING_PAYMENT' } });
        if (unpaid >= BOOKING_MAX_UNPAID_PER_GUEST) {
          throw new AppException(
            ErrorCode.BOOKING_TOO_MANY_PENDING,
            `Finish or cancel your other ${unpaid} unpaid bookings first`,
            HttpStatus.CONFLICT,
          );
        }
        await assertStayBookable(tx, listing, input, { now });

        const quote = await this.pricing.quote(tx, listing.id, input.checkIn, input.checkOut);
        if (quote.total !== input.expectedTotal) {
          throw new AppException(
            ErrorCode.BOOKING_PRICE_CHANGED,
            `The total is now ${quote.total} ${quote.currency}`,
            HttpStatus.CONFLICT,
          );
        }
        const { mode } = await this.mode(tx, listing, guestId);
        if (mode === 'REQUEST' && !input.message) {
          throw new AppException(
            ErrorCode.BOOKING_MESSAGE_REQUIRED,
            'Write a message to the host to send a booking request',
            HttpStatus.BAD_REQUEST,
          );
        }

        const hostFeeBps = await this.settings.get('booking.hostFeeBps');
        const paymentWindowMinutes = await this.settings.get('booking.paymentWindowMinutes');
        const policies = await this.settings.get('cancellation.policies');
        const earnings = hostEarnings(quote.total, 0, hostFeeBps);
        const booking = await tx.booking.create({
          data: {
            code: await this.uniqueCode(tx),
            listingId: listing.id,
            guestId,
            hostId: listing.hostId,
            status: 'AWAITING_PAYMENT',
            instantBook: mode === 'INSTANT',
            checkIn: toDate(input.checkIn),
            checkOut: toDate(input.checkOut),
            nights: quote.nights,
            guestCount: input.guests,
            guestMessage: input.message,
            currency: quote.currency,
            nightlyRates: quote.nightlyRates as unknown as Prisma.InputJsonValue,
            subtotal: BigInt(quote.subtotal),
            discountType: quote.discount?.type ?? null,
            discountPercent: quote.discount?.percent ?? null,
            discountAmount: BigInt(quote.discount?.amount ?? 0),
            totalPrice: BigInt(quote.total),
            hostFeeBps,
            hostFeeAmount: BigInt(earnings.hostFeeAmount),
            hostPayout: BigInt(earnings.hostPayout),
            cancellationPolicy: listing.cancellationPolicy,
            cancellationRule: policies[listing.cancellationPolicy] as unknown as Prisma.InputJsonValue,
            expiresAt: new Date(now.getTime() + paymentWindowMinutes * 60_000),
          },
        });
        const payment = await this.payments.start(tx, booking);
        await auditBooking(tx, guestId, 'booking.created', booking.id, { mode, total: quote.total });
        return {
          bookingId: booking.id,
          code: booking.code,
          paymentId: payment.id,
          expiresAt: booking.expiresAt!.toISOString(),
        };
      });
    } catch (error) {
      if (isOverlapViolation(error)) {
        throw new AppException(
          ErrorCode.LISTING_DATES_UNAVAILABLE,
          'Some of these nights are not available',
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }
  }

  /** Thanh toán thất bại: mở lần thanh toán mới (còn lần đang chờ thì dùng lại) */
  async retryPayment(guestId: string, bookingId: string, now = new Date()): Promise<CreatedBooking> {
    const result = await this.prisma.$transaction(async (tx) => {
      const status = await lockBooking(tx, bookingId, { guestId });
      const booking = await tx.booking.findUniqueOrThrow({
        where: { id: bookingId },
        include: { payments: { orderBy: { id: 'desc' }, take: 1 } },
      });
      if (status !== 'AWAITING_PAYMENT') {
        return { error: this.notPayable(status, booking.submittedAt) };
      }
      if (booking.expiresAt! <= now) {
        await this.transitions.abandonPayment(tx, booking, null, 'expired', now);
        return { error: paymentExpired() };
      }
      const latest = booking.payments[0];
      const payment = latest?.status === 'PENDING' ? latest : await this.payments.start(tx, booking);
      return {
        created: {
          bookingId,
          code: booking.code,
          paymentId: payment.id,
          expiresAt: booking.expiresAt!.toISOString(),
        },
      };
    });
    if (result.error) {
      throw result.error;
    }
    return result.created!;
  }

  // Cổng thanh toán giả lập

  async session(guestId: string, paymentId: string): Promise<MockPaymentSession> {
    const payment = await this.prisma.payment.findFirst({
      where: { id: paymentId, booking: { guestId } },
      include: sessionInclude,
    });
    if (!payment) {
      throw new NotFoundException();
    }
    return toSession(payment);
  }

  /**
   * Khách chọn kết quả trên cổng. Với cổng thật đây là chỗ nhận callback/webhook.
   * Thành công: Instant Book thu tiền và xác nhận ngay; Request to Book giữ tiền và chờ host.
   * Thất bại: booking vẫn chờ thanh toán, khách thử lại được tới hết hạn giữ lịch.
   */
  async completePayment(
    guestId: string,
    paymentId: string,
    outcome: MockPaymentOutcome,
    now = new Date(),
  ): Promise<MockPaymentSession> {
    const bookingId = await this.bookingOf(guestId, paymentId);
    const result = await this.prisma.$transaction(
      async (tx): Promise<{ effects: BookingEffects; error?: AppException }> => {
        const status = await lockBooking(tx, bookingId, { guestId });
        const booking = await tx.booking.findUniqueOrThrow({
          where: { id: bookingId },
          include: notifiableInclude,
        });
        if (status !== 'AWAITING_PAYMENT') {
          return { effects: noEffects(), error: this.notPayable(status, booking.submittedAt) };
        }
        if (booking.expiresAt! <= now) {
          await this.transitions.abandonPayment(tx, booking, null, 'expired', now);
          return { effects: noEffects(), error: paymentExpired() };
        }
        const payment = await tx.payment.findUniqueOrThrow({ where: { id: paymentId } });

        if (outcome === 'FAILURE') {
          await this.payments.fail(tx, payment, MOCK_DECLINE_REASON, now);
          await auditBooking(tx, guestId, 'booking.payment_failed', bookingId, { paymentId });
          return { effects: noEffects() };
        }

        if (booking.instantBook) {
          await this.payments.succeed(tx, payment, true, now);
          await tx.booking.update({
            where: { id: bookingId },
            data: { status: 'CONFIRMED', submittedAt: now, confirmedAt: now, expiresAt: null },
          });
          await auditBooking(tx, guestId, 'booking.confirmed', bookingId, { paymentId });
          return { effects: await this.events.record(tx, booking, 'BOOKING_CONFIRMED') };
        }

        const responseHours = await this.settings.get('booking.requestResponseHours');
        const expiresAt = new Date(now.getTime() + responseHours * 3_600_000);
        await this.payments.succeed(tx, payment, false, now);
        await tx.booking.update({
          where: { id: bookingId },
          data: { status: 'PENDING_HOST_APPROVAL', submittedAt: now, expiresAt },
        });
        await auditBooking(tx, guestId, 'booking.requested', bookingId, {
          paymentId,
          expiresAt: expiresAt.toISOString(),
        });
        return {
          effects: await this.events.record(tx, booking, 'BOOKING_REQUESTED', {
            expiresAt: expiresAt.toISOString(),
          }),
        };
      },
    );
    await this.events.publish(result.effects);
    if (result.error) {
      throw result.error;
    }
    return this.session(guestId, paymentId);
  }

  /** Khách bấm "Hủy" trên cổng: bỏ đặt phòng và nhả lịch ngay */
  async cancelPayment(guestId: string, paymentId: string, now = new Date()): Promise<MockPaymentSession> {
    const bookingId = await this.bookingOf(guestId, paymentId);
    await this.prisma.$transaction(async (tx) => {
      const status = await lockBooking(tx, bookingId, { guestId });
      if (status === 'AWAITING_PAYMENT') {
        await this.transitions.abandonPayment(tx, { id: bookingId }, guestId, 'cancelled', now);
        return;
      }
      const booking = await tx.booking.findUniqueOrThrow({
        where: { id: bookingId },
        select: { submittedAt: true },
      });
      // Đã hết hạn từ trước: coi như đã hủy
      if (status !== 'EXPIRED' || booking.submittedAt) {
        throw bookingStatusConflict(status, 'cancel the payment of');
      }
    });
    return this.session(guestId, paymentId);
  }

  // Nội bộ

  private async publicListing(db: Db, id: string): Promise<CheckoutListing> {
    const listing = await db.listing.findFirst({
      where: { id, ...PUBLIC_LISTING_WHERE },
      select: checkoutListingSelect,
    });
    if (!listing) {
      throw new NotFoundException();
    }
    return listing;
  }

  private ownListing(): AppException {
    return new AppException(
      ErrorCode.BOOKING_OWN_LISTING,
      'You cannot book your own listing',
      HttpStatus.FORBIDDEN,
    );
  }

  private notPayable(status: BookingStatus, submittedAt: Date | null): AppException {
    // Hết hạn khi còn ở bước thanh toán: báo riêng để web mời khách đặt lại
    return status === 'EXPIRED' && !submittedAt ? paymentExpired() : bookingStatusConflict(status, 'pay for');
  }

  private async bookingOf(guestId: string, paymentId: string): Promise<string> {
    const payment = await this.prisma.payment.findFirst({
      where: { id: paymentId, booking: { guestId } },
      select: { bookingId: true },
    });
    if (!payment) {
      throw new NotFoundException();
    }
    return payment.bookingId;
  }

  /**
   * Instant Book khi listing bật và, nếu host yêu cầu "lịch sử tốt", khách có ít nhất một đánh giá
   * đã công bố từ host khác và không có đánh giá nào từ 2 sao trở xuống. Không thì gửi yêu cầu.
   */
  private async mode(
    db: Db,
    listing: Pick<CheckoutListing, 'instantBook' | 'instantBookRequiresGoodTrackRecord' | 'hostId'>,
    guestId: string,
  ): Promise<{ mode: BookingMode; needsTrackRecord: boolean }> {
    if (!listing.instantBook) {
      return { mode: 'REQUEST', needsTrackRecord: false };
    }
    if (!listing.instantBookRequiresGoodTrackRecord) {
      return { mode: 'INSTANT', needsTrackRecord: false };
    }
    const published = { subjectId: guestId, type: 'HOST_TO_GUEST', ...PUBLIC_REVIEW_WHERE } as const;
    const good = await db.review.count({ where: { ...published, authorId: { not: listing.hostId } } });
    const bad = await db.review.count({ where: { ...published, overallRating: { lte: 2 } } });
    return good > 0 && bad === 0
      ? { mode: 'INSTANT', needsTrackRecord: false }
      : { mode: 'REQUEST', needsTrackRecord: true };
  }

  /**
   * Trước khi giữ lịch mới: bỏ các booking chờ thanh toán đã quá hạn trên listing này và của khách
   * này, cùng booking dở của chính khách trên listing này (khách quay lại trang đặt và bấm lại).
   * Dòng đang bị khóa (khách đang ở cổng) thì bỏ qua.
   */
  private async releaseUnpaid(tx: Tx, guestId: string, listingId: string, now: Date): Promise<void> {
    const rows = await tx.$queryRaw<{ id: string; guestId: string; expiresAt: Date }[]>`
      SELECT "id", "guestId", "expiresAt" FROM "Booking"
      WHERE "status" = 'AWAITING_PAYMENT'
        AND (("listingId" = ${listingId}::uuid AND ("expiresAt" <= ${now} OR "guestId" = ${guestId}::uuid))
          OR ("guestId" = ${guestId}::uuid AND "expiresAt" <= ${now}))
      FOR UPDATE SKIP LOCKED`;
    for (const row of rows) {
      const overdue = row.expiresAt <= now;
      await this.transitions.abandonPayment(
        tx,
        row,
        overdue ? null : guestId,
        overdue ? 'expired' : 'superseded',
        now,
      );
    }
  }

  private async uniqueCode(tx: Tx): Promise<string> {
    // 35 bit ngẫu nhiên: trùng gần như không xảy ra, vẫn kiểm tra cho chắc
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = generateBookingCode();
      if (!(await tx.booking.findUnique({ where: { code }, select: { id: true } }))) {
        return code;
      }
    }
    throw new Error('Could not generate a unique booking code');
  }
}

function toSession(payment: SessionPayment): MockPaymentSession {
  const { booking } = payment;
  return {
    id: payment.id,
    status: payment.status,
    amount: Number(payment.amount),
    currency: payment.currency,
    failureReason: payment.failureReason,
    intent: booking.instantBook ? 'CAPTURE' : 'AUTHORIZE',
    booking: {
      id: booking.id,
      code: booking.code,
      status: booking.status,
      listingId: booking.listingId,
      listingTitle: booking.listing.title ?? '',
      checkIn: toDay(booking.checkIn),
      checkOut: toDay(booking.checkOut),
      guestCount: booking.guestCount,
      expiresAt: booking.status === 'AWAITING_PAYMENT' ? (booking.expiresAt?.toISOString() ?? null) : null,
    },
  };
}
