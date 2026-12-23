import { Injectable } from '@nestjs/common';
import {
  DEFAULT_CURRENCY,
  addDays,
  toDate,
  toDay,
  type HostEarnings,
  type HostToday,
  type Paginated,
  type PayoutDto,
  type PayoutsQuery,
  type UpcomingPayout,
} from '@beeana/shared';
import { auditBooking } from '../bookings/booking-records.js';
import { nextOffsetCursor, offsetCursor } from '../bookings/pagination.js';
import { stayInstants } from '../bookings/stay-times.js';
import { Prisma, type Notification } from '../generated/prisma/client.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { buildEarnings, vietnamYearMonth } from './earnings-report.js';

/** Số khoản mỗi lượt cron xử lý; còn thì lượt sau làm tiếp */
const JOB_BATCH = 100;
const HOUR_MS = 60 * 60 * 1000;
/** Số khoản sắp nhận trả về trong báo cáo thu nhập */
const UPCOMING_LIMIT = 10;

/** Booking được chi tiền cho host: đã xác nhận/đã ở, hoặc khách hủy mà host vẫn được giữ một phần */
const PAYABLE_WHERE = {
  hostPayout: { gt: 0 },
  status: { in: ['CONFIRMED', 'COMPLETED', 'CANCELLED_BY_GUEST'] },
} as const satisfies Prisma.BookingWhereInput;

const stayListingSelect = {
  id: true,
  title: true,
  timezone: true,
  checkInStartTime: true,
  checkOutTime: true,
} satisfies Prisma.ListingSelect;

/**
 * Payout giả lập (H7). Cron lên lịch một khoản chi cho mỗi booking khi đã qua giờ nhận phòng
 * `payout.delayHoursAfterCheckIn` giờ (sau giờ nhận phòng booking không hủy được nữa nên số tiền đã chốt),
 * rồi chi các khoản tới hạn vào phương thức nhận tiền mặc định. Host chưa có phương thức thì khoản chi
 * được giữ lại, thêm phương thức xong thì chi ngay. Chọn dòng bằng FOR UPDATE SKIP LOCKED và
 * `Payout.bookingId` là unique, nên không chi trùng.
 */
@Injectable()
export class PayoutsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Cron: tạo khoản chi SCHEDULED cho booking đã tới hạn chi */
  async scheduleDue(now = new Date()): Promise<number> {
    const delay = (await this.settings.get('payout.delayHoursAfterCheckIn')) * HOUR_MS;
    // Lấy dư một ngày cho các múi giờ đi trước UTC, rồi lọc chính xác theo giờ nhận phòng
    const cutoff = toDate(addDays(toDay(now), 1));
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        {
          id: string;
          hostId: string;
          checkIn: Date;
          checkOut: Date;
          hostPayout: bigint;
          currency: string;
          timezone: string;
          checkInStartTime: string | null;
          checkOutTime: string | null;
        }[]
      >`
        SELECT b."id", b."hostId", b."checkIn", b."checkOut", b."hostPayout", b."currency",
               l."timezone", l."checkInStartTime", l."checkOutTime"
        FROM "Booking" b JOIN "Listing" l ON l."id" = b."listingId"
        WHERE b."hostPayout" > 0 AND b."checkIn" <= ${cutoff}
          AND b."status" IN ('CONFIRMED', 'COMPLETED', 'CANCELLED_BY_GUEST')
          AND NOT EXISTS (SELECT 1 FROM "Payout" p WHERE p."bookingId" = b."id")
        ORDER BY b."checkIn" LIMIT ${JOB_BATCH}
        FOR UPDATE OF b SKIP LOCKED`;
      const due = rows.flatMap((row) => {
        const { checkInAt } = stayInstants(row, toDay(row.checkIn), toDay(row.checkOut));
        const scheduledAt = new Date(checkInAt.getTime() + delay);
        return scheduledAt <= now ? [{ row, scheduledAt }] : [];
      });
      if (due.length === 0) {
        return 0;
      }
      await tx.payout.createMany({
        data: due.map(({ row, scheduledAt }) => ({
          hostId: row.hostId,
          bookingId: row.id,
          amount: row.hostPayout,
          currency: row.currency,
          scheduledAt,
        })),
        skipDuplicates: true,
      });
      return due.length;
    });
  }

  /**
   * Chi các khoản SCHEDULED đã tới hạn của host có phương thức nhận tiền mặc định (giả lập: chuyển ngay).
   * `hostId`: chỉ chi cho một host (vừa thêm phương thức nhận tiền).
   */
  async payScheduled(now = new Date(), hostId?: string): Promise<number> {
    let count = 0;
    const created = await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ id: string; methodId: string; bankName: string; last4: string }[]>`
        SELECT p."id", m."id" AS "methodId", m."bankName", m."accountNumberLast4" AS "last4"
        FROM "Payout" p
        JOIN "PayoutMethod" m ON m."userId" = p."hostId" AND m."isDefault"
        WHERE p."status" = 'SCHEDULED' AND p."scheduledAt" <= ${now}
          ${hostId ? Prisma.sql`AND p."hostId" = ${hostId}::uuid` : Prisma.empty}
        ORDER BY p."scheduledAt" LIMIT ${JOB_BATCH}
        FOR UPDATE OF p SKIP LOCKED`;
      const notifications: Notification[] = [];
      for (const row of rows) {
        const payout = await tx.payout.update({
          where: { id: row.id },
          data: {
            status: 'PAID',
            paidAt: now,
            payoutMethodId: row.methodId,
            bankName: row.bankName,
            accountLast4: row.last4,
          },
          include: { booking: { select: { code: true, listing: { select: { title: true } } } } },
        });
        await auditBooking(tx, null, 'payout.paid', payout.bookingId, {
          payoutId: payout.id,
          amount: Number(payout.amount),
        });
        notifications.push(
          ...(await this.notifications.create(tx, [
            {
              userId: payout.hostId,
              type: 'PAYOUT_PAID',
              data: {
                payoutId: payout.id,
                bookingId: payout.bookingId,
                code: payout.booking.code,
                listingTitle: payout.booking.listing.title ?? '',
                amount: Number(payout.amount),
                currency: payout.currency,
                bankName: row.bankName,
                accountLast4: row.last4,
              },
            },
          ])),
        );
      }
      count = rows.length;
      return notifications;
    });
    await this.notifications.dispatch(created);
    return count;
  }

  /** Cron: lên lịch rồi chi */
  async processDue(now = new Date()): Promise<{ scheduled: number; paid: number }> {
    const scheduled = await this.scheduleDue(now);
    const paid = await this.payScheduled(now);
    return { scheduled, paid };
  }

  /** Báo cáo thu nhập của host theo năm (mặc định năm hiện tại, giờ Việt Nam) */
  async earnings(hostId: string, year: number | undefined, now = new Date()): Promise<HostEarnings> {
    const delay = (await this.settings.get('payout.delayHoursAfterCheckIn')) * HOUR_MS;
    const [paid, scheduled, unscheduled, methods] = await Promise.all([
      this.prisma.payout.findMany({
        where: { hostId, status: 'PAID' },
        select: {
          amount: true,
          paidAt: true,
          booking: { select: { listing: { select: { id: true, title: true } } } },
        },
      }),
      this.prisma.payout.findMany({
        where: { hostId, status: 'SCHEDULED' },
        include: {
          booking: {
            include: { listing: { select: stayListingSelect }, guest: { select: { firstName: true } } },
          },
        },
      }),
      this.prisma.booking.findMany({
        where: { hostId, ...PAYABLE_WHERE, payout: null },
        include: { listing: { select: stayListingSelect }, guest: { select: { firstName: true } } },
      }),
      this.prisma.payoutMethod.count({ where: { userId: hostId, isDefault: true } }),
    ]);
    const hasPayoutMethod = methods > 0;

    const upcoming: UpcomingPayout[] = [
      ...scheduled.map((payout) => ({
        ...this.upcomingBase(payout.booking),
        amount: Number(payout.amount),
        currency: payout.currency,
        expectedAt: payout.scheduledAt.toISOString(),
        held: !hasPayoutMethod,
      })),
      ...unscheduled.map((booking) => {
        const { checkInAt } = stayInstants(booking.listing, toDay(booking.checkIn), toDay(booking.checkOut));
        return {
          ...this.upcomingBase(booking),
          amount: Number(booking.hostPayout),
          currency: booking.currency,
          expectedAt: new Date(checkInAt.getTime() + delay).toISOString(),
          // Đã tới hạn nhưng cron chưa kịp lên lịch: cũng coi như đang giữ nếu chưa có phương thức
          held: !hasPayoutMethod && checkInAt.getTime() + delay <= now.getTime(),
        };
      }),
    ].sort((a, b) => a.expectedAt.localeCompare(b.expectedAt));

    const currentYear = vietnamYearMonth(now).year;
    return buildEarnings({
      year: year ?? currentYear,
      currentYear,
      currency: DEFAULT_CURRENCY,
      paid: paid.map((payout) => ({
        listing: { id: payout.booking.listing.id, title: payout.booking.listing.title ?? '' },
        amount: Number(payout.amount),
        paidAt: payout.paidAt!,
      })),
      upcoming,
      hasPayoutMethod,
      upcomingLimit: UPCOMING_LIMIT,
    });
  }

  /** Trang Hôm nay: host có tiền sắp nhận mà chưa có phương thức nhận tiền, và các khoản đang giữ vì thế */
  async pendingSummary(hostId: string, now = new Date()): Promise<HostToday['payouts']> {
    const none = { methodMissing: false, heldCount: 0, heldAmount: 0, currency: DEFAULT_CURRENCY };
    if ((await this.prisma.payoutMethod.count({ where: { userId: hostId, isDefault: true } })) > 0) {
      return none;
    }
    const delay = (await this.settings.get('payout.delayHoursAfterCheckIn')) * HOUR_MS;
    const [scheduled, unscheduled] = await Promise.all([
      this.prisma.payout.aggregate({
        where: { hostId, status: 'SCHEDULED' },
        _count: { _all: true },
        _sum: { amount: true },
      }),
      this.prisma.booking.findMany({
        where: { hostId, ...PAYABLE_WHERE, payout: null },
        select: { checkIn: true, checkOut: true, hostPayout: true, listing: { select: stayListingSelect } },
      }),
    ]);
    // Đã tới hạn nhưng cron chưa kịp lên lịch cũng tính là đang giữ, như trong báo cáo thu nhập
    const due = unscheduled.filter((booking) => {
      const { checkInAt } = stayInstants(booking.listing, toDay(booking.checkIn), toDay(booking.checkOut));
      return checkInAt.getTime() + delay <= now.getTime();
    });
    return {
      methodMissing: scheduled._count._all + unscheduled.length > 0,
      heldCount: scheduled._count._all + due.length,
      heldAmount:
        Number(scheduled._sum.amount ?? 0) +
        due.reduce((sum, booking) => sum + Number(booking.hostPayout), 0),
      currency: DEFAULT_CURRENCY,
    };
  }

  /** Lịch sử chi (đã chi và đang chờ), mới nhất trước */
  async history(hostId: string, query: PayoutsQuery): Promise<Paginated<PayoutDto>> {
    const offset = offsetCursor(query.cursor);
    const rows = await this.prisma.payout.findMany({
      where: { hostId },
      orderBy: [{ scheduledAt: 'desc' }, { id: 'desc' }],
      skip: offset,
      take: query.limit + 1,
      include: {
        booking: {
          select: {
            id: true,
            code: true,
            checkIn: true,
            checkOut: true,
            listing: { select: { id: true, title: true } },
            guest: { select: { firstName: true } },
          },
        },
      },
    });
    return {
      items: rows.slice(0, query.limit).map((row) => ({
        id: row.id,
        status: row.status,
        amount: Number(row.amount),
        currency: row.currency,
        scheduledAt: row.scheduledAt.toISOString(),
        paidAt: row.paidAt?.toISOString() ?? null,
        booking: {
          id: row.booking.id,
          code: row.booking.code,
          checkIn: toDay(row.booking.checkIn),
          checkOut: toDay(row.booking.checkOut),
        },
        listing: { id: row.booking.listing.id, title: row.booking.listing.title ?? '' },
        guestName: row.booking.guest.firstName,
        method:
          row.bankName && row.accountLast4
            ? { bankName: row.bankName, accountLast4: row.accountLast4 }
            : null,
      })),
      nextCursor: nextOffsetCursor(offset, query.limit, rows.length),
    };
  }

  private upcomingBase(booking: {
    id: string;
    code: string;
    checkIn: Date;
    checkOut: Date;
    listing: { id: string; title: string | null };
    guest: { firstName: string };
  }) {
    return {
      bookingId: booking.id,
      code: booking.code,
      listing: { id: booking.listing.id, title: booking.listing.title ?? '' },
      guestName: booking.guest.firstName,
      checkIn: toDay(booking.checkIn),
      checkOut: toDay(booking.checkOut),
    };
  }
}
