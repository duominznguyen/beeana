import { Injectable, Logger } from '@nestjs/common';
import {
  addDays,
  nextSuperhostEvaluation,
  superhostMeets,
  toDate,
  toDay,
  todayInVietnam,
  zonedInstant,
  type AuditAction,
  type SuperhostCriteria,
  type SuperhostStats,
  type SuperhostStatus,
} from '@beeana/shared';
import type { Notification } from '../generated/prisma/client.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { hostResponseCounts, toResponseStats } from './host-response-stats.js';

const VIETNAM_TIME_ZONE = 'Asia/Ho_Chi_Minh';
/** Số host tính số liệu trong một lượt */
const EVALUATION_BATCH = 200;

export interface SuperhostPeriod {
  /** Ngày đầu kỳ */
  start: string;
  /** Ngày cuối kỳ (tính cả ngày này) */
  end: string;
}

/** Kỳ 12 tháng kết thúc ngay trước ngày `endExclusive` (ngày theo giờ Việt Nam) */
export function superhostPeriod(endExclusive: string): SuperhostPeriod {
  const [year, month, day] = endExclusive.split('-');
  // 29/02 lùi một năm thành 28/02
  const start =
    month === '02' && day === '29' ? `${Number(year) - 1}-02-28` : `${Number(year) - 1}-${month}-${day}`;
  return { start, end: addDays(endExclusive, -1) };
}

/** Tỷ lệ host hủy trên số booking được xác nhận trong kỳ (không vượt 1 khi hủy booking xác nhận từ kỳ trước) */
export function cancellationRate(cancelled: number, confirmed: number): number {
  return cancelled === 0 ? 0 : cancelled / Math.max(confirmed, cancelled);
}

function vietnamMidnight(day: string): Date {
  return zonedInstant(day, '00:00', VIETNAM_TIME_ZONE);
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export interface EvaluationResult {
  evaluated: number;
  granted: number;
  revoked: number;
}

/**
 * Superhost (H8). Đầu mỗi quý xét mọi host trên số liệu 12 tháng trước đó: điểm trung bình các đánh giá
 * khách viết được công bố trong kỳ, số chuyến hoàn tất (theo ngày trả phòng) và tổng số đêm, tỷ lệ host
 * hủy, tỷ lệ phản hồi trong 24 giờ. Mỗi lần xét ghi một SuperhostEvaluation (unique [hostId, periodEnd]
 * nên chạy lại cùng ngày không ghi trùng, không báo lại), đổi huy hiệu và báo host khi trạng thái đổi.
 */
@Injectable()
export class SuperhostService {
  private readonly logger = new Logger(SuperhostService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Số liệu 12 tháng của từng host, kỳ kết thúc ngay trước `endExclusive` */
  async stats(hostIds: string[], endExclusive: string): Promise<Map<string, SuperhostStats>> {
    const { start, end } = superhostPeriod(endExclusive);
    const startAt = vietnamMidnight(start);
    const endAt = vietnamMidnight(endExclusive);
    const hosts = { in: hostIds };
    const [ratings, stays, cancelled, confirmed, responses] = await Promise.all([
      this.prisma.review.groupBy({
        by: ['subjectId'],
        where: {
          subjectId: hosts,
          type: 'GUEST_TO_HOST',
          publishedAt: { gte: startAt, lt: endAt },
          hiddenAt: null,
        },
        _avg: { overallRating: true },
        _count: { _all: true },
      }),
      this.prisma.booking.groupBy({
        by: ['hostId'],
        where: { hostId: hosts, status: 'COMPLETED', checkOut: { gte: toDate(start), lte: toDate(end) } },
        _count: { _all: true },
        _sum: { nights: true },
      }),
      this.prisma.booking.groupBy({
        by: ['hostId'],
        where: { hostId: hosts, status: 'CANCELLED_BY_HOST', cancelledAt: { gte: startAt, lt: endAt } },
        _count: { _all: true },
      }),
      this.prisma.booking.groupBy({
        by: ['hostId'],
        where: { hostId: hosts, confirmedAt: { gte: startAt, lt: endAt } },
        _count: { _all: true },
      }),
      hostResponseCounts(this.prisma, hostIds, startAt, endAt),
    ]);

    const ratingBy = new Map(ratings.map((row) => [row.subjectId, row]));
    const staysBy = new Map(stays.map((row) => [row.hostId, row]));
    const cancelledBy = new Map(cancelled.map((row) => [row.hostId, row._count._all]));
    const confirmedBy = new Map(confirmed.map((row) => [row.hostId, row._count._all]));
    return new Map(
      hostIds.map((hostId) => {
        const rating = ratingBy.get(hostId);
        const stay = staysBy.get(hostId);
        const average = rating?._avg.overallRating;
        return [
          hostId,
          {
            ratingAvg: average === null || average === undefined ? null : round2(average),
            reviewCount: rating?._count._all ?? 0,
            completedStays: stay?._count._all ?? 0,
            totalNights: stay?._sum.nights ?? 0,
            cancellationRate: cancellationRate(cancelledBy.get(hostId) ?? 0, confirmedBy.get(hostId) ?? 0),
            responseRate: toResponseStats(responses.get(hostId)).responseRate,
          },
        ];
      }),
    );
  }

  /**
   * Xét Superhost cho kỳ 12 tháng kết thúc ngay trước `evaluationDay` (cron chạy 00:00 ngày đầu quý).
   * Xét host đang là Superhost, có chỗ ở đang đăng, hoặc có chuyến trả phòng trong kỳ; `onlyHostIds`
   * giới hạn trong vài host (test).
   */
  async evaluate(evaluationDay = todayInVietnam(), onlyHostIds?: string[]): Promise<EvaluationResult> {
    const criteria = await this.settings.get('superhost.criteria');
    const period = superhostPeriod(evaluationDay);
    const evaluatedAt = vietnamMidnight(evaluationDay);
    const candidates = await this.prisma.user.findMany({
      where: {
        ...(onlyHostIds && { id: { in: onlyHostIds } }),
        superhostEvaluations: { none: { periodEnd: toDate(period.end) } },
        OR: [
          { isSuperhost: true },
          { listings: { some: { status: 'PUBLISHED' } } },
          { hostBookings: { some: { checkOut: { gte: toDate(period.start), lte: toDate(period.end) } } } },
        ],
      },
      select: { id: true },
      orderBy: { id: 'asc' },
    });

    const result: EvaluationResult = { evaluated: 0, granted: 0, revoked: 0 };
    for (let index = 0; index < candidates.length; index += EVALUATION_BATCH) {
      const hostIds = candidates.slice(index, index + EVALUATION_BATCH).map((host) => host.id);
      const stats = await this.stats(hostIds, evaluationDay);
      for (const hostId of hostIds) {
        const change = await this.record(hostId, stats.get(hostId)!, criteria, period, evaluatedAt);
        if (change !== null) {
          result.evaluated += 1;
        }
        if (change === 'granted') {
          result.granted += 1;
        } else if (change === 'revoked') {
          result.revoked += 1;
        }
      }
    }
    this.logger.log(
      `Superhost ${period.end}: xét ${result.evaluated} host, cấp ${result.granted}, thu hồi ${result.revoked}`,
    );
    return result;
  }

  /** Tiến độ Superhost của host trên số liệu 12 tháng tới hôm nay */
  async status(hostId: string, now = new Date()): Promise<SuperhostStatus> {
    const today = todayInVietnam(now);
    const endExclusive = addDays(today, 1);
    const period = superhostPeriod(endExclusive);
    const [user, stats, criteria, last] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: hostId },
        select: { isSuperhost: true, superhostSince: true },
      }),
      this.stats([hostId], endExclusive),
      this.settings.get('superhost.criteria'),
      this.prisma.superhostEvaluation.findFirst({
        where: { hostId },
        orderBy: { periodEnd: 'desc' },
        select: { periodEnd: true, qualified: true },
      }),
    ]);
    const current = stats.get(hostId)!;
    return {
      isSuperhost: user.isSuperhost,
      since: user.superhostSince?.toISOString() ?? null,
      periodStart: period.start,
      periodEnd: period.end,
      stats: current,
      criteria,
      meets: superhostMeets(current, criteria),
      nextEvaluationOn: nextSuperhostEvaluation(today),
      lastEvaluation: last ? { periodEnd: toDay(last.periodEnd), qualified: last.qualified } : null,
    };
  }

  /** Ghi kết quả xét của một host; null nếu kỳ này đã xét rồi */
  private async record(
    hostId: string,
    stats: SuperhostStats,
    criteria: SuperhostCriteria,
    period: SuperhostPeriod,
    evaluatedAt: Date,
  ): Promise<'granted' | 'revoked' | 'unchanged' | null> {
    const meets = superhostMeets(stats, criteria);
    const qualified = meets.rating && meets.stays && meets.cancellation && meets.response;
    const outcome = await this.prisma.$transaction(async (tx) => {
      const [user] = await tx.$queryRaw<{ isSuperhost: boolean }[]>`
        SELECT "isSuperhost" FROM "User" WHERE "id" = ${hostId}::uuid FOR UPDATE
      `;
      if (!user) {
        return null;
      }
      const created = await tx.superhostEvaluation.createMany({
        data: [
          {
            hostId,
            periodStart: toDate(period.start),
            periodEnd: toDate(period.end),
            ratingAvg: stats.ratingAvg,
            completedStays: stats.completedStays,
            totalNights: stats.totalNights,
            cancellationRate: stats.cancellationRate,
            responseRate: stats.responseRate,
            qualified,
          },
        ],
        skipDuplicates: true,
      });
      if (created.count === 0) {
        return null;
      }
      if (user.isSuperhost === qualified) {
        return { change: 'unchanged' as const, notifications: [] as Notification[] };
      }
      await tx.user.update({
        where: { id: hostId },
        data: { isSuperhost: qualified, superhostSince: qualified ? evaluatedAt : null },
      });
      await tx.auditLog.create({
        data: {
          action: (qualified ? 'superhost.granted' : 'superhost.revoked') satisfies AuditAction,
          entityType: 'User',
          entityId: hostId,
          metadata: { periodEnd: period.end },
        },
      });
      const notifications = await this.notifications.create(tx, [
        {
          userId: hostId,
          type: qualified ? 'SUPERHOST_GRANTED' : 'SUPERHOST_REVOKED',
          data: {
            periodEnd: period.end,
            ratingAvg: stats.ratingAvg,
            completedStays: stats.completedStays,
            cancellationRate: stats.cancellationRate,
            responseRate: stats.responseRate,
          },
        },
      ]);
      return { change: qualified ? ('granted' as const) : ('revoked' as const), notifications };
    });
    if (!outcome) {
      return null;
    }
    await this.notifications.dispatch(outcome.notifications);
    return outcome.change;
  }
}
