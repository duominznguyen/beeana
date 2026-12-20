import type { ConversationRole } from '@beeana/shared';
import type { Conversation, Prisma } from '../generated/prisma/client.js';

/*
 * Đọc và khóa dòng Conversation trong transaction. Gửi tin, đánh dấu đã đọc và ghi tin hệ thống
 * đều khóa dòng trước rồi mới lấy thời điểm hiện tại, nên các tin của một hội thoại có thứ tự rõ ràng
 * và mốc "đã đọc" không bao giờ đứng trước một tin đã commit. Thứ tự khóa: Booking rồi Conversation.
 */

type Tx = Prisma.TransactionClient;

export const conversationContextInclude = {
  listing: { select: { title: true } },
  guest: { select: { firstName: true, status: true } },
  host: { select: { firstName: true, status: true } },
} satisfies Prisma.ConversationInclude;

/** Dòng Conversation kèm tên listing, tên và trạng thái của hai bên (để gửi thông báo) */
export type ConversationContext = Prisma.ConversationGetPayload<{
  include: typeof conversationContextInclude;
}>;

/**
 * Hội thoại của khách về một listing: tạo nếu chưa có, rồi khóa dòng. Hai booking hoặc hai tin
 * của cùng khách, cùng listing chạy song song cũng chỉ tạo một hội thoại (ON CONFLICT DO NOTHING,
 * bên đến sau chờ bên kia commit rồi khóa dòng đã có).
 */
export async function upsertConversation(
  tx: Tx,
  ref: { listingId: string; guestId: string; hostId: string },
  at: Date,
): Promise<ConversationContext> {
  await tx.conversation.createMany({
    data: [{ ...ref, lastMessageAt: at, createdAt: at }],
    skipDuplicates: true,
  });
  const [row] = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Conversation"
    WHERE "listingId" = ${ref.listingId}::uuid AND "guestId" = ${ref.guestId}::uuid
    FOR UPDATE`;
  return tx.conversation.findUniqueOrThrow({ where: { id: row.id }, include: conversationContextInclude });
}

/** Khóa hội thoại mà `userId` là khách hoặc host; null nếu không có hoặc không phải của người này */
export async function lockConversation(
  tx: Tx,
  id: string,
  userId: string,
): Promise<ConversationContext | null> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Conversation"
    WHERE "id" = ${id}::uuid AND ${userId}::uuid IN ("guestId", "hostId")
    FOR UPDATE`;
  if (rows.length === 0) {
    return null;
  }
  return tx.conversation.findUniqueOrThrow({ where: { id }, include: conversationContextInclude });
}

/** Vai của người dùng trong hội thoại (gọi khi đã biết người này thuộc hội thoại) */
export function roleIn(conversation: Pick<Conversation, 'hostId'>, userId: string): ConversationRole {
  return conversation.hostId === userId ? 'host' : 'guest';
}

export function otherRole(role: ConversationRole): ConversationRole {
  return role === 'host' ? 'guest' : 'host';
}

/** Người dùng ở vai `role` của hội thoại */
export function participantId(
  conversation: Pick<Conversation, 'guestId' | 'hostId'>,
  role: ConversationRole,
): string {
  return role === 'host' ? conversation.hostId : conversation.guestId;
}

/** Bên kia còn tin USER mà `role` chưa đọc */
export function hasUnread(
  conversation: Pick<
    Conversation,
    'lastGuestMessageAt' | 'lastHostMessageAt' | 'guestLastReadAt' | 'hostLastReadAt'
  >,
  role: ConversationRole,
): boolean {
  const incoming = role === 'host' ? conversation.lastGuestMessageAt : conversation.lastHostMessageAt;
  const readAt = role === 'host' ? conversation.hostLastReadAt : conversation.guestLastReadAt;
  return incoming !== null && (readAt === null || incoming > readAt);
}
