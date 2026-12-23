import { Injectable, NotFoundException } from '@nestjs/common';
import {
  toDate,
  toDay,
  todayInVietnam,
  type HostReservationTab,
  type HostReservationsQuery,
  type Paginated,
  type ReservationDetail,
  type ReservationListItem,
} from '@beeana/shared';
import type { Prisma } from '../generated/prisma/client.js';
import { ConversationsService } from '../messaging/conversations.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { bookingReviewState, reviewSelect } from '../reviews/review-state.js';
import { BookingMapper, bookingInstants, bookingPrice, profileSelect } from './booking.mapper.js';
import { nextOffsetCursor, offsetCursor } from './pagination.js';

const CANCELLED_STATUSES = ['DECLINED', 'EXPIRED', 'CANCELLED_BY_GUEST', 'CANCELLED_BY_HOST'] as const;

/** Điều kiện của từng tab theo ngày hôm nay (giờ Việt Nam) */
function tabWhere(tab: HostReservationTab, today: Date): Prisma.BookingWhereInput {
  switch (tab) {
    case 'pending':
      return { status: 'PENDING_HOST_APPROVAL' };
    case 'upcoming':
      return { status: 'CONFIRMED', checkIn: { gt: today } };
    case 'current':
      return { status: 'CONFIRMED', checkIn: { lte: today }, checkOut: { gte: today } };
    case 'past':
      // Đã trả phòng nhưng cron chưa kịp chuyển sang COMPLETED cũng tính là đã qua
      return { OR: [{ status: 'COMPLETED' }, { status: 'CONFIRMED', checkOut: { lt: today } }] };
    case 'cancelled':
      return { status: { in: [...CANCELLED_STATUSES] } };
  }
}

const TAB_ORDER: Record<HostReservationTab, Prisma.BookingOrderByWithRelationInput[]> = {
  pending: [{ expiresAt: 'asc' }, { id: 'asc' }],
  upcoming: [{ checkIn: 'asc' }, { id: 'asc' }],
  current: [{ checkOut: 'asc' }, { id: 'asc' }],
  past: [{ checkOut: 'desc' }, { id: 'desc' }],
  cancelled: [{ updatedAt: 'desc' }, { id: 'desc' }],
};

const listingSelect = {
  id: true,
  title: true,
  timezone: true,
  checkInStartTime: true,
  checkOutTime: true,
  photos: { orderBy: { position: 'asc' }, take: 1, select: { objectKey: true } },
} satisfies Prisma.ListingSelect;

/**
 * Đặt phòng của host (H4). Chỉ gồm booking khách đã qua bước thanh toán: booking bỏ dở ở cổng
 * không làm phiền host.
 */
@Injectable()
export class HostReservationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mapper: BookingMapper,
    private readonly conversations: ConversationsService,
  ) {}

  async list(
    hostId: string,
    query: HostReservationsQuery,
    now = new Date(),
  ): Promise<Paginated<ReservationListItem>> {
    const offset = offsetCursor(query.cursor);
    const rows = await this.prisma.booking.findMany({
      where: {
        hostId,
        submittedAt: { not: null },
        ...(query.listingId && { listingId: query.listingId }),
        ...tabWhere(query.tab, toDate(todayInVietnam(now))),
      },
      orderBy: TAB_ORDER[query.tab],
      skip: offset,
      take: query.limit + 1,
      include: {
        listing: { select: listingSelect },
        guest: { select: { id: true, firstName: true, avatarKey: true, identityVerifiedAt: true } },
      },
    });
    const items = rows.slice(0, query.limit);
    return {
      items: items.map((row) => ({
        id: row.id,
        code: row.code,
        status: row.status,
        instantBook: row.instantBook,
        checkIn: toDay(row.checkIn),
        checkOut: toDay(row.checkOut),
        nights: row.nights,
        guestCount: row.guestCount,
        currency: row.currency,
        totalPrice: Number(row.totalPrice),
        hostPayout: Number(row.hostPayout),
        listing: {
          id: row.listing.id,
          title: row.listing.title ?? '',
          coverPhotoUrl: this.mapper.coverUrl(row.listing),
        },
        guest: {
          id: row.guest.id,
          firstName: row.guest.firstName,
          avatarUrl: this.mapper.url(row.guest.avatarKey),
          identityVerified: row.guest.identityVerifiedAt !== null,
        },
        expiresAt: row.status === 'PENDING_HOST_APPROVAL' ? (row.expiresAt?.toISOString() ?? null) : null,
        submittedAt: row.submittedAt!.toISOString(),
      })),
      nextCursor: nextOffsetCursor(offset, query.limit, rows.length),
    };
  }

  async detail(hostId: string, id: string, now = new Date()): Promise<ReservationDetail> {
    const row = await this.prisma.booking.findFirst({
      where: { id, hostId, submittedAt: { not: null } },
      include: {
        listing: { select: listingSelect },
        guest: { select: profileSelect },
        reviews: { select: reviewSelect },
      },
    });
    if (!row) {
      throw new NotFoundException();
    }
    const completedTrips = await this.prisma.booking.count({
      where: { guestId: row.guestId, status: 'COMPLETED' },
    });
    const { checkInAt, checkOutAt } = bookingInstants(row, row.listing);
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
      hostFeeBps: row.hostFeeBps,
      hostFeeAmount: Number(row.hostFeeAmount),
      hostPayout: Number(row.hostPayout),
      cancellationPolicy: row.cancellationPolicy,
      expiresAt: row.status === 'PENDING_HOST_APPROVAL' ? (row.expiresAt?.toISOString() ?? null) : null,
      submittedAt: row.submittedAt?.toISOString() ?? null,
      confirmedAt: row.confirmedAt?.toISOString() ?? null,
      declinedAt: row.declinedAt?.toISOString() ?? null,
      cancelledAt: row.cancelledAt?.toISOString() ?? null,
      cancellationReason: row.cancellationReason,
      completedAt: row.completedAt?.toISOString() ?? null,
      listing: {
        id: row.listing.id,
        title: row.listing.title ?? '',
        coverPhotoUrl: this.mapper.coverUrl(row.listing),
      },
      guest: { ...this.mapper.profile(row.guest), completedTrips },
      canRespond: row.status === 'PENDING_HOST_APPROVAL' && row.expiresAt !== null && row.expiresAt > now,
      canCancel: row.status === 'CONFIRMED' && checkInAt > now,
      review: bookingReviewState(row, 'host', now),
    };
  }
}
