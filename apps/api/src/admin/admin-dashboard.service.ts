import { Injectable } from '@nestjs/common';
import { todayInVietnam, type AdminDashboard } from '@beeana/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { feeRevenueReport } from './fee-revenue.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Trang tổng quan của admin (A1): số user, listing, booking; doanh thu phí theo thời gian; việc đang chờ */
@Injectable()
export class AdminDashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async dashboard(year: number | undefined, now = new Date()): Promise<AdminDashboard> {
    const today = todayInVietnam(now);
    const currentYear = Number(today.slice(0, 4));
    const shownYear = year ?? currentYear;
    const since = new Date(now.getTime() - 30 * DAY_MS);
    const confirmed = { confirmedAt: { not: null } };
    const [
      users,
      newUsers,
      published,
      pendingReview,
      bookings,
      recentBookings,
      identityVerifications,
      reports,
      days,
      years,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { createdAt: { gte: since } } }),
      this.prisma.listing.count({ where: { status: 'PUBLISHED' } }),
      this.prisma.listing.count({ where: { status: 'PENDING_REVIEW' } }),
      this.prisma.booking.count({ where: confirmed }),
      this.prisma.booking.count({ where: { confirmedAt: { gte: since } } }),
      this.prisma.identityVerification.count({ where: { status: 'PENDING' } }),
      this.prisma.report.count({ where: { status: 'OPEN' } }),
      this.prisma.$queryRaw<{ checkIn: Date; hostFee: bigint }[]>`
        SELECT "checkIn", sum("hostFeeAmount")::bigint AS "hostFee"
        FROM "Booking"
        WHERE "confirmedAt" IS NOT NULL
          AND "checkIn" >= make_date(${shownYear}::int, 1, 1)
          AND "checkIn" < make_date(${shownYear}::int + 1, 1, 1)
        GROUP BY "checkIn"`,
      this.prisma.$queryRaw<{ year: number }[]>`
        SELECT DISTINCT extract(year FROM "checkIn")::int AS "year"
        FROM "Booking"
        WHERE "confirmedAt" IS NOT NULL`,
    ]);
    return {
      users: { total: users, newLast30Days: newUsers },
      listings: { published, pendingReview },
      bookings: { total: bookings, confirmedLast30Days: recentBookings },
      pending: { listings: pendingReview, identityVerifications, reports },
      revenue: feeRevenueReport({
        year: shownYear,
        currentYear,
        today,
        yearsWithData: years.map((row) => row.year),
        days: days.map((row) => ({
          checkIn: row.checkIn.toISOString().slice(0, 10),
          hostFee: Number(row.hostFee),
        })),
      }),
    };
  }
}
