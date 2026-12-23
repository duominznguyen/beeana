import { RESPONSE_WINDOW_HOURS, responseTimeBucket, type HostResponseStats } from '@beeana/shared';
import type { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';

type Db = Prisma.TransactionClient | PrismaService;

const WINDOW_MS = RESPONSE_WINDOW_HOURS * 60 * 60 * 1000;

/*
 * Tỷ lệ và thời gian phản hồi của host (H8), tính từ HostResponse (ghi từ GĐ 5):
 *   - Chỉ tính lượt bắt đầu trong khoảng [since, until) và đã ngã ngũ tại `until`: host đã trả lời,
 *     hoặc đã quá 24 giờ mà chưa trả lời.
 *   - Bỏ yêu cầu đặt phòng khách tự rút trước khi tròn 24 giờ mà host chưa kịp trả lời.
 *   - "Đã phản hồi" = trả lời trong vòng 24 giờ. Thời gian phản hồi = trung vị của các lần đã trả lời.
 */

export interface ResponseCounts {
  total: number;
  responded: number;
  /** Trung vị số phút từ lúc khách gửi tới lúc host trả lời; null khi chưa trả lời lần nào */
  medianMinutes: number | null;
}

export function toResponseStats(counts: ResponseCounts | undefined): HostResponseStats {
  if (!counts || counts.total === 0) {
    return { responseRate: null, responseTime: null };
  }
  return {
    responseRate: counts.responded / counts.total,
    responseTime: counts.medianMinutes === null ? null : responseTimeBucket(counts.medianMinutes),
  };
}

/** Số lượt cần trả lời và đã trả lời của từng host; host không có lượt nào thì không có trong Map */
export async function hostResponseCounts(
  db: Db,
  hostIds: string[],
  since: Date,
  until: Date,
): Promise<Map<string, ResponseCounts>> {
  if (hostIds.length === 0) {
    return new Map();
  }
  const settledBefore = new Date(until.getTime() - WINDOW_MS);
  const window = `${RESPONSE_WINDOW_HOURS} hours`;
  const rows = await db.$queryRaw<
    { hostId: string; total: bigint; responded: bigint; medianMinutes: number | null }[]
  >`
    SELECT r."hostId",
           count(*) AS total,
           count(*) FILTER (
             WHERE r."respondedAt" <= r."requestedAt" + ${window}::interval
           ) AS responded,
           percentile_cont(0.5) WITHIN GROUP (
             ORDER BY extract(epoch FROM r."respondedAt" - r."requestedAt") / 60
           ) FILTER (WHERE r."respondedAt" <= ${until}) AS "medianMinutes"
    FROM "HostResponse" r
    LEFT JOIN "Booking" b ON b."id" = r."bookingId"
    WHERE r."hostId" = ANY(${hostIds}::uuid[])
      AND r."requestedAt" >= ${since} AND r."requestedAt" < ${until}
      AND (r."respondedAt" <= ${until} OR r."requestedAt" <= ${settledBefore})
      AND NOT coalesce(
        r."respondedAt" IS NULL
          AND b."status" = 'CANCELLED_BY_GUEST'
          AND b."cancelledAt" < r."requestedAt" + ${window}::interval,
        false
      )
    GROUP BY r."hostId"
  `;
  return new Map(
    rows.map((row) => [
      row.hostId,
      {
        total: Number(row.total),
        responded: Number(row.responded),
        medianMinutes: row.medianMinutes === null ? null : Number(row.medianMinutes),
      },
    ]),
  );
}

/** Tỷ lệ/thời gian phản hồi của một host trong khoảng [since, until) */
export async function hostResponseStats(
  db: Db,
  hostId: string,
  since: Date,
  until: Date,
): Promise<HostResponseStats> {
  const counts = await hostResponseCounts(db, [hostId], since, until);
  return toResponseStats(counts.get(hostId));
}
