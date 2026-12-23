import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import {
  ErrorCode,
  toDay,
  type CancellationPreview,
  type Paginated,
  type TripDetail,
  type TripListItem,
  type TripsQuery,
  type TripTab,
} from '@beeana/shared';
import { AppException } from '../common/errors/app.exception.js';
import type { Prisma } from '../generated/prisma/client.js';
import { ConversationsService } from '../messaging/conversations.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { bookingReviewState, reviewSelect } from '../reviews/review-state.js';
import { SettingsService } from '../settings/settings.service.js';
import { BookingTransitionsService } from './booking-transitions.service.js';
import {
  BookingMapper,
  addressSelect,
  bookingInstants,
  bookingListingSelect,
  bookingMoney,
  bookingPrice,
  profileSelect,
} from './booking.mapper.js';
import { refundSchedule } from './cancellation.js';
import { offsetCursor, nextOffsetCursor } from './pagination.js';

const TAB_WHERE: Record<TripTab, Prisma.BookingWhereInput> = {
  upcoming: { status: { in: ['PENDING_HOST_APPROVAL', 'CONFIRMED'] } },
  past: { status: 'COMPLETED' },
  cancelled: { status: { in: ['DECLINED', 'EXPIRED', 'CANCELLED_BY_GUEST', 'CANCELLED_BY_HOST'] } },
};

const TAB_ORDER: Record<TripTab, Prisma.BookingOrderByWithRelationInput[]> = {
  upcoming: [{ checkIn: 'asc' }, { id: 'asc' }],
  past: [{ checkIn: 'desc' }, { id: 'desc' }],
  cancelled: [{ updatedAt: 'desc' }, { id: 'desc' }],
};

/** Trạng thái khách được thấy địa chỉ chính xác và hướng dẫn nhận phòng */
const ADDRESS_VISIBLE = new Set(['CONFIRMED', 'COMPLETED']);

const tripDetailInclude = {
  listing: { select: { ...bookingListingSelect, ...addressSelect } },
  host: { select: profileSelect },
  payments: { orderBy: { id: 'asc' }, include: { refunds: true } },
  reviews: { select: reviewSelect },
} satisfies Prisma.BookingInclude;

type TripRow = Prisma.BookingGetPayload<{ include: typeof tripDetailInclude }>;

/**
 * Chuyến đi của khách (G5). Danh sách chỉ gồm booking đã qua bước thanh toán (`submittedAt`);
 * booking bỏ dở ở cổng vẫn mở được bằng link trực tiếp để khách thanh toán tiếp.
 */
@Injectable()
export class TripsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mapper: BookingMapper,
    private readonly transitions: BookingTransitionsService,
    private readonly settings: SettingsService,
    private readonly conversations: ConversationsService,
  ) {}

  async list(guestId: string, query: TripsQuery, now = new Date()): Promise<Paginated<TripListItem>> {
    const offset = offsetCursor(query.cursor);
    const rows = await this.prisma.booking.findMany({
      where: { guestId, submittedAt: { not: null }, ...TAB_WHERE[query.tab] },
      orderBy: TAB_ORDER[query.tab],
      skip: offset,
      take: query.limit + 1,
      include: {
        listing: { select: bookingListingSelect },
        host: { select: { id: true, firstName: true, avatarKey: true } },
        reviews: { where: { type: 'GUEST_TO_HOST' }, select: { id: true } },
      },
    });
    const items = rows.slice(0, query.limit);
    return {
      items: items.map((row) => ({
        id: row.id,
        code: row.code,
        status: row.status,
        checkIn: toDay(row.checkIn),
        checkOut: toDay(row.checkOut),
        nights: row.nights,
        guestCount: row.guestCount,
        currency: row.currency,
        totalPrice: Number(row.totalPrice),
        listing: this.mapper.listingSummary(row.listing),
        host: {
          id: row.host.id,
          firstName: row.host.firstName,
          avatarUrl: this.mapper.url(row.host.avatarKey),
        },
        expiresAt: row.status === 'PENDING_HOST_APPROVAL' ? (row.expiresAt?.toISOString() ?? null) : null,
        submittedAt: row.submittedAt!.toISOString(),
        reviewDue:
          row.status === 'COMPLETED' &&
          row.reviewDeadlineAt !== null &&
          row.reviewDeadlineAt > now &&
          row.reviews.length === 0,
      })),
      nextCursor: nextOffsetCursor(offset, query.limit, rows.length),
    };
  }

  async detail(guestId: string, id: string, now = new Date()): Promise<TripDetail> {
    const row = await this.find(guestId, id);
    const { checkInAt, checkOutAt } = bookingInstants(row, row.listing);
    const payable = row.status === 'AWAITING_PAYMENT' && row.expiresAt !== null && row.expiresAt > now;
    return {
      id: row.id,
      code: row.code,
      status: row.status,
      instantBook: row.instantBook,
      checkIn: toDay(row.checkIn),
      checkOut: toDay(row.checkOut),
      checkInAt: checkInAt.toISOString(),
      checkOutAt: checkOutAt.toISOString(),
      guestCount: row.guestCount,
      guestMessage: row.guestMessage,
      conversationId: await this.conversations.conversationIdFor(row.listingId, row.guestId),
      price: bookingPrice(row),
      money: bookingMoney(row.payments),
      cancellationPolicy: row.cancellationPolicy,
      expiresAt: ['AWAITING_PAYMENT', 'PENDING_HOST_APPROVAL'].includes(row.status)
        ? (row.expiresAt?.toISOString() ?? null)
        : null,
      submittedAt: row.submittedAt?.toISOString() ?? null,
      confirmedAt: row.confirmedAt?.toISOString() ?? null,
      declinedAt: row.declinedAt?.toISOString() ?? null,
      cancelledAt: row.cancelledAt?.toISOString() ?? null,
      cancellationReason: row.cancellationReason,
      completedAt: row.completedAt?.toISOString() ?? null,
      listing: { ...this.mapper.listingSummary(row.listing), ...this.mapper.houseRules(row.listing) },
      host: this.mapper.profile(row.host),
      address: ADDRESS_VISIBLE.has(row.status) ? this.mapper.address(row.listing) : null,
      canCancel: row.status === 'PENDING_HOST_APPROVAL' || (row.status === 'CONFIRMED' && checkInAt > now),
      pendingPaymentId: payable ? (row.payments.at(-1)?.id ?? null) : null,
      review: bookingReviewState(row, 'guest', now),
    };
  }

  /** Số tiền được hoàn nếu hủy bây giờ, và các mốc còn lại */
  async cancellationPreview(guestId: string, id: string, now = new Date()): Promise<CancellationPreview> {
    const row = await this.find(guestId, id);
    const total = Number(row.totalPrice);
    if (row.status === 'PENDING_HOST_APPROVAL') {
      return {
        kind: 'WITHDRAW',
        policy: row.cancellationPolicy,
        currency: row.currency,
        total,
        refundAmount: total,
        refundPercent: 100,
        excludesFirstNight: false,
        schedule: [],
      };
    }
    const outcome = row.status === 'CONFIRMED' ? await this.transitions.refundOutcome(row, now) : null;
    if (!outcome) {
      throw new AppException(
        ErrorCode.BOOKING_CANCEL_CLOSED,
        'This booking can no longer be cancelled',
        HttpStatus.CONFLICT,
      );
    }
    const policies = await this.settings.get('cancellation.policies');
    const schedule = refundSchedule(this.transitions.refundInput(row), policies[row.cancellationPolicy], now);
    return {
      kind: 'CANCEL',
      policy: row.cancellationPolicy,
      currency: row.currency,
      total,
      refundAmount: outcome.refundAmount,
      refundPercent: outcome.refundPercent,
      excludesFirstNight: outcome.excludesFirstNight,
      schedule: schedule.map((period) => ({
        until: period.until.toISOString(),
        refundPercent: period.refundPercent,
        excludesFirstNight: period.excludesFirstNight,
        refundAmount: period.refundAmount,
      })),
    };
  }

  private async find(guestId: string, id: string): Promise<TripRow> {
    const row = await this.prisma.booking.findFirst({ where: { id, guestId }, include: tripDetailInclude });
    if (!row) {
      throw new NotFoundException();
    }
    return row;
  }
}
