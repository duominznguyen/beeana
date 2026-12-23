import { Injectable } from '@nestjs/common';
import { addDays, toDate, todayInVietnam, type HostToday, type HostTodayTab } from '@beeana/shared';
import { BookingMapper, reservationListInclude } from '../bookings/booking.mapper.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PayoutsService } from '../payouts/payouts.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ReviewsService } from '../reviews/reviews.service.js';

/** Số mục tối đa của mỗi danh sách */
const TODAY_LIMIT = 10;
/** "Sắp tới" gồm các chuyến nhận phòng trong chừng này ngày */
const UPCOMING_DAYS = 30;

type BookingTab = Exclude<HostTodayTab, 'reviews'>;

/** Điều kiện và thứ tự của từng danh sách đặt phòng theo ngày hôm nay (giờ Việt Nam) */
function bookingTabs(
  today: string,
): Record<
  BookingTab,
  { where: Prisma.BookingWhereInput; orderBy: Prisma.BookingOrderByWithRelationInput[] }
> {
  const day = toDate(today);
  const tomorrow = toDate(addDays(today, 1));
  return {
    // Cron chuyển COMPLETED sau giờ trả phòng, nên khách trả phòng hôm nay có thể đã COMPLETED
    checkingOut: {
      where: { status: { in: ['CONFIRMED', 'COMPLETED'] }, checkOut: day },
      orderBy: [{ checkIn: 'asc' }, { id: 'asc' }],
    },
    hosting: {
      where: { status: 'CONFIRMED', checkIn: { lt: day }, checkOut: { gt: day } },
      orderBy: [{ checkOut: 'asc' }, { id: 'asc' }],
    },
    arriving: {
      where: { status: 'CONFIRMED', checkIn: { gte: day, lte: tomorrow } },
      orderBy: [{ checkIn: 'asc' }, { id: 'asc' }],
    },
    upcoming: {
      where: {
        status: 'CONFIRMED',
        checkIn: { gt: tomorrow, lte: toDate(addDays(today, UPCOMING_DAYS)) },
      },
      orderBy: [{ checkIn: 'asc' }, { id: 'asc' }],
    },
  };
}

/** Trang Hôm nay của host (H6) */
@Injectable()
export class HostTodayService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mapper: BookingMapper,
    private readonly reviews: ReviewsService,
    private readonly payouts: PayoutsService,
  ) {}

  async today(hostId: string, now = new Date()): Promise<HostToday> {
    const today = todayInVietnam(now);
    const tabs = Object.entries(bookingTabs(today)) as [
      BookingTab,
      ReturnType<typeof bookingTabs>[BookingTab],
    ][];
    const [lists, reviews, payouts] = await Promise.all([
      Promise.all(
        tabs.map(async ([tab, { where, orderBy }]) => {
          const scoped = { hostId, ...where };
          const [rows, count] = await Promise.all([
            this.prisma.booking.findMany({
              where: scoped,
              orderBy,
              take: TODAY_LIMIT,
              include: reservationListInclude,
            }),
            this.prisma.booking.count({ where: scoped }),
          ]);
          return { tab, items: rows.map((row) => this.mapper.reservationListItem(row)), count };
        }),
      ),
      this.reviews.pendingForHost(hostId, TODAY_LIMIT, now),
      this.payouts.pendingSummary(hostId, now),
    ]);
    const byTab = Object.fromEntries(lists.map((list) => [list.tab, list])) as Record<
      BookingTab,
      (typeof lists)[number]
    >;
    return {
      today,
      counts: {
        checkingOut: byTab.checkingOut.count,
        hosting: byTab.hosting.count,
        arriving: byTab.arriving.count,
        upcoming: byTab.upcoming.count,
        reviews: reviews.count,
      },
      checkingOut: byTab.checkingOut.items,
      hosting: byTab.hosting.items,
      arriving: byTab.arriving.items,
      upcoming: byTab.upcoming.items,
      reviews: reviews.items,
      payouts,
    };
  }
}
