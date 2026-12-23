import type { BookingStatus, ConversationRole, ConversationStage, InboxFilter } from '@beeana/shared';
import { Prisma } from '../generated/prisma/client.js';

/*
 * Truy vấn hộp thư: mỗi dòng là một hội thoại kèm trạng thái chưa đọc, tin cuối và "booking liên quan".
 * Danh sách và trang chi tiết dùng chung để quy tắc tính giai đoạn chỉ nằm ở một chỗ.
 *
 * Booking liên quan (giữa khách và listing, chỉ tính booking khách đã qua bước thanh toán):
 * yêu cầu đang chờ host, rồi kỳ ở đã xác nhận chưa kết thúc gần nhất, rồi booking mới nhất.
 * Giai đoạn tính từ booking đó và "hôm nay" (giờ Việt Nam), cùng quy tắc với các tab đặt phòng
 * của host; không lưu sẵn vì giai đoạn đổi theo thời gian mà không có sự kiện nào.
 */

export interface InboxRow {
  id: string;
  listingId: string;
  guestId: string;
  hostId: string;
  lastMessageAt: Date;
  unread: boolean;
  counterpartLastReadAt: Date | null;
  stage: ConversationStage;
  bookingId: string | null;
  bookingCode: string | null;
  bookingStatus: BookingStatus | null;
  bookingCheckIn: Date | null;
  bookingCheckOut: Date | null;
  bookingGuestCount: number | null;
  messageId: string | null;
  messageType: 'USER' | 'SYSTEM' | null;
  messageSenderId: string | null;
  messageBody: string | null;
  messageData: unknown;
  messageBookingId: string | null;
  messageCreatedAt: Date | null;
  messageHiddenAt: Date | null;
}

export interface InboxQuery {
  userId: string;
  role: ConversationRole;
  /** Hôm nay theo giờ Việt Nam, "YYYY-MM-DD" */
  today: string;
  filter?: InboxFilter;
  listingId?: string;
  conversationId?: string;
  /** Keyset: chỉ lấy hội thoại đứng sau mốc này (lastMessageAt giảm dần, rồi id giảm dần) */
  after?: { lastMessageAt: Date; id: string };
  limit: number;
}

/** Nội dung tin cuối trong danh sách được cắt bớt ở database */
const LAST_MESSAGE_BODY_LENGTH = 160;

const FILTERS: Record<InboxFilter, Prisma.Sql> = {
  all: Prisma.sql`TRUE`,
  unread: Prisma.sql`x."unread"`,
  inquiry: Prisma.sql`x."stage" = 'INQUIRY'`,
  pending: Prisma.sql`x."stage" = 'PENDING'`,
  upcoming: Prisma.sql`x."stage" = 'UPCOMING'`,
  current: Prisma.sql`x."stage" = 'CURRENT'`,
  past: Prisma.sql`x."stage" = 'PAST'`,
  cancelled: Prisma.sql`x."stage" = 'CANCELLED'`,
};

export async function queryInbox(db: Prisma.TransactionClient, query: InboxQuery): Promise<InboxRow[]> {
  const host = query.role === 'host';
  const today = Prisma.sql`${query.today}::date`;
  const conditions = [
    host ? Prisma.sql`c."hostId" = ${query.userId}::uuid` : Prisma.sql`c."guestId" = ${query.userId}::uuid`,
  ];
  if (query.listingId) {
    conditions.push(Prisma.sql`c."listingId" = ${query.listingId}::uuid`);
  }
  if (query.conversationId) {
    conditions.push(Prisma.sql`c."id" = ${query.conversationId}::uuid`);
  }
  if (query.after) {
    conditions.push(
      Prisma.sql`(c."lastMessageAt", c."id") < (${query.after.lastMessageAt}, ${query.after.id}::uuid)`,
    );
  }
  const unread = host
    ? Prisma.sql`COALESCE(c."lastGuestMessageAt" > COALESCE(c."hostLastReadAt", '-infinity'), FALSE)`
    : Prisma.sql`COALESCE(c."lastHostMessageAt" > COALESCE(c."guestLastReadAt", '-infinity'), FALSE)`;
  const counterpartLastReadAt = host ? Prisma.sql`c."guestLastReadAt"` : Prisma.sql`c."hostLastReadAt"`;
  const liveStay = Prisma.sql`bk."status" = 'CONFIRMED' AND bk."checkOut" >= ${today}`;

  return db.$queryRaw<InboxRow[]>`
    SELECT * FROM (
      SELECT
        c."id", c."listingId", c."guestId", c."hostId", c."lastMessageAt",
        ${unread} AS "unread",
        ${counterpartLastReadAt} AS "counterpartLastReadAt",
        CASE
          WHEN b."id" IS NULL THEN 'INQUIRY'
          WHEN b."status" = 'PENDING_HOST_APPROVAL' THEN 'PENDING'
          WHEN b."status" = 'CONFIRMED' AND b."checkIn" > ${today} THEN 'UPCOMING'
          WHEN b."status" = 'CONFIRMED' AND b."checkOut" >= ${today} THEN 'CURRENT'
          WHEN b."status" IN ('CONFIRMED', 'COMPLETED') THEN 'PAST'
          ELSE 'CANCELLED'
        END AS "stage",
        b."id" AS "bookingId", b."code" AS "bookingCode", b."status"::text AS "bookingStatus",
        b."checkIn" AS "bookingCheckIn", b."checkOut" AS "bookingCheckOut",
        b."guestCount" AS "bookingGuestCount",
        m."id" AS "messageId", m."type"::text AS "messageType", m."senderId" AS "messageSenderId",
        left(m."body", ${LAST_MESSAGE_BODY_LENGTH}) AS "messageBody", m."data" AS "messageData",
        m."bookingId" AS "messageBookingId", m."createdAt" AS "messageCreatedAt",
        m."hiddenAt" AS "messageHiddenAt"
      FROM "Conversation" c
      LEFT JOIN LATERAL (
        SELECT bk."id", bk."code", bk."status", bk."checkIn", bk."checkOut", bk."guestCount"
        FROM "Booking" bk
        WHERE bk."guestId" = c."guestId" AND bk."listingId" = c."listingId" AND bk."submittedAt" IS NOT NULL
        ORDER BY
          CASE WHEN bk."status" = 'PENDING_HOST_APPROVAL' THEN 0 WHEN ${liveStay} THEN 1 ELSE 2 END,
          CASE WHEN ${liveStay} THEN bk."checkIn" END ASC NULLS LAST,
          bk."submittedAt" DESC
        LIMIT 1
      ) b ON TRUE
      LEFT JOIN LATERAL (
        SELECT * FROM "Message" mm
        WHERE mm."conversationId" = c."id"
        ORDER BY mm."createdAt" DESC, mm."id" DESC
        LIMIT 1
      ) m ON TRUE
      WHERE ${Prisma.join(conditions, ' AND ')}
    ) x
    WHERE ${FILTERS[query.filter ?? 'all']}
    ORDER BY x."lastMessageAt" DESC, x."id" DESC
    LIMIT ${query.limit}`;
}
