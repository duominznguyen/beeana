import { Injectable, NotFoundException } from '@nestjs/common';
import {
  ErrorCode,
  toDay,
  type AdminBookingDetail,
  type AdminBookingListItem,
  type AdminBookingsQuery,
  type BookingPartyDto,
  type Paginated,
} from '@beeana/shared';
import { bookingPrice } from '../bookings/booking.mapper.js';
import { bookingCancellationRule } from '../bookings/cancellation.js';
import { AppException } from '../common/errors/app.exception.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const partySelect = { id: true, firstName: true, lastName: true, email: true } satisfies Prisma.UserSelect;

const listInclude = {
  listing: { select: { id: true, title: true } },
  guest: { select: partySelect },
  host: { select: partySelect },
} satisfies Prisma.BookingInclude;

type ListRow = Prisma.BookingGetPayload<{ include: typeof listInclude }>;

/**
 * Tra cứu booking (A5): mọi trạng thái, kể cả booking khách bỏ dở ở cổng thanh toán.
 * Chỉ đọc: admin không đổi trạng thái booking ở MVP.
 */
@Injectable()
export class AdminBookingsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Mới tạo trước. Cursor là id (UUID v7, tăng theo thời gian tạo). */
  async list(query: AdminBookingsQuery): Promise<Paginated<AdminBookingListItem>> {
    if (query.cursor && !UUID.test(query.cursor)) {
      throw new AppException(ErrorCode.BAD_REQUEST, 'Invalid cursor');
    }
    const q = query.q;
    const rows = await this.prisma.booking.findMany({
      where: {
        status: query.status,
        ...(q && {
          OR: [
            { code: { equals: q.toUpperCase() } },
            { guest: { email: { contains: q, mode: 'insensitive' } } },
            { host: { email: { contains: q, mode: 'insensitive' } } },
            { listing: { title: { contains: q, mode: 'insensitive' } } },
          ],
        }),
      },
      orderBy: { id: 'desc' },
      take: query.limit + 1,
      ...(query.cursor && { cursor: { id: query.cursor }, skip: 1 }),
      include: listInclude,
    });
    const items = rows.slice(0, query.limit);
    return {
      items: items.map((row) => this.toListItem(row)),
      nextCursor: rows.length > query.limit ? items.at(-1)!.id : null,
    };
  }

  async detail(id: string): Promise<AdminBookingDetail> {
    const [row, logs] = await Promise.all([
      this.prisma.booking.findUnique({
        where: { id },
        include: {
          ...listInclude,
          payments: { orderBy: { id: 'asc' }, include: { refunds: { orderBy: { id: 'asc' } } } },
          payout: true,
        },
      }),
      this.prisma.auditLog.findMany({
        where: { entityType: 'Booking', entityId: id },
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: { actor: { select: { id: true, firstName: true, lastName: true } } },
      }),
    ]);
    if (!row) {
      throw new NotFoundException();
    }
    return {
      ...this.toListItem(row),
      price: bookingPrice(row),
      hostFeeBps: row.hostFeeBps,
      hostFeeAmount: Number(row.hostFeeAmount),
      hostPayout: Number(row.hostPayout),
      cancellationPolicy: row.cancellationPolicy,
      cancellationRule: bookingCancellationRule(row),
      guestMessage: row.guestMessage,
      expiresAt: row.expiresAt?.toISOString() ?? null,
      confirmedAt: row.confirmedAt?.toISOString() ?? null,
      declinedAt: row.declinedAt?.toISOString() ?? null,
      cancelledAt: row.cancelledAt?.toISOString() ?? null,
      cancellationReason: row.cancellationReason,
      completedAt: row.completedAt?.toISOString() ?? null,
      payments: row.payments.map((payment) => ({
        id: payment.id,
        provider: payment.provider,
        providerRef: payment.providerRef,
        amount: Number(payment.amount),
        currency: payment.currency,
        status: payment.status,
        failureReason: payment.failureReason,
        createdAt: payment.createdAt.toISOString(),
        authorizedAt: payment.authorizedAt?.toISOString() ?? null,
        capturedAt: payment.capturedAt?.toISOString() ?? null,
        voidedAt: payment.voidedAt?.toISOString() ?? null,
        failedAt: payment.failedAt?.toISOString() ?? null,
        refunds: payment.refunds.map((refund) => ({
          id: refund.id,
          amount: Number(refund.amount),
          currency: refund.currency,
          status: refund.status,
          reason: refund.reason,
          providerRef: refund.providerRef,
          processedAt: refund.processedAt?.toISOString() ?? null,
          createdAt: refund.createdAt.toISOString(),
        })),
      })),
      payout: row.payout && {
        id: row.payout.id,
        amount: Number(row.payout.amount),
        status: row.payout.status,
        scheduledAt: row.payout.scheduledAt.toISOString(),
        paidAt: row.payout.paidAt?.toISOString() ?? null,
      },
      history: logs.map((log) => ({
        id: log.id,
        action: log.action,
        actor: log.actor,
        metadata: log.metadata as Record<string, unknown> | null,
        createdAt: log.createdAt.toISOString(),
      })),
    };
  }

  private toListItem(row: ListRow): AdminBookingListItem {
    const party = (user: ListRow['guest']): BookingPartyDto => ({
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
    });
    return {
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
      listing: { id: row.listing.id, title: row.listing.title ?? '' },
      guest: party(row.guest),
      host: party(row.host),
      createdAt: row.createdAt.toISOString(),
      submittedAt: row.submittedAt?.toISOString() ?? null,
    };
  }
}
