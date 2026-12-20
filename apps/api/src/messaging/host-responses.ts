import type { Prisma } from '../generated/prisma/client.js';

/*
 * Ghi nhận lúc khách chờ host trả lời và lúc host trả lời (H8: tỷ lệ và thời gian phản hồi, GĐ 6
 * mới tính). Giống Airbnb, chỉ tính hai loại lượt:
 *   - INQUIRY: tin hỏi đầu tiên của khách trong hội thoại (host chưa từng nhắn, chưa có lượt nào).
 *     Xong khi host nhắn lại, hoặc chấp nhận/từ chối yêu cầu đặt phòng trong hội thoại.
 *   - BOOKING_REQUEST: mỗi yêu cầu đặt phòng. Xong khi host chấp nhận hoặc từ chối.
 * Khách nhắn tiếp sau đó (vd "Cảm ơn!") không mở lượt mới, để host không bị tính là chưa trả lời.
 *
 * Mọi hàm chạy trong transaction đang giữ khóa dòng Conversation.
 */

type Tx = Prisma.TransactionClient;

interface ConversationRef {
  id: string;
  hostId: string;
  /** Host đã từng gửi tin USER trong hội thoại */
  lastHostMessageAt: Date | null;
}

/** Khách gửi tin: mở lượt INQUIRY nếu đây là lần đầu khách liên hệ */
export async function openInquiry(tx: Tx, conversation: ConversationRef, at: Date): Promise<void> {
  if (conversation.lastHostMessageAt) {
    return;
  }
  const existing = await tx.hostResponse.count({ where: { conversationId: conversation.id } });
  if (existing > 0) {
    return;
  }
  await tx.hostResponse.createMany({
    data: [
      { conversationId: conversation.id, hostId: conversation.hostId, kind: 'INQUIRY', requestedAt: at },
    ],
    skipDuplicates: true,
  });
}

/** Host nhắn lại: xong lượt tin hỏi đầu tiên (nếu còn chờ) */
export async function answerInquiry(tx: Tx, conversationId: string, at: Date): Promise<void> {
  await tx.hostResponse.updateMany({
    where: { conversationId, kind: 'INQUIRY', respondedAt: null },
    data: { respondedAt: at },
  });
}

/** Khách gửi yêu cầu đặt phòng */
export async function openBookingRequest(
  tx: Tx,
  conversation: ConversationRef,
  bookingId: string,
  at: Date,
): Promise<void> {
  await tx.hostResponse.createMany({
    data: [
      {
        conversationId: conversation.id,
        hostId: conversation.hostId,
        kind: 'BOOKING_REQUEST',
        bookingId,
        requestedAt: at,
      },
    ],
    skipDuplicates: true,
  });
}

/** Host chấp nhận hoặc từ chối yêu cầu: trả lời cả yêu cầu đó lẫn tin hỏi đầu tiên đang chờ */
export async function answerBookingRequest(
  tx: Tx,
  conversationId: string,
  bookingId: string,
  at: Date,
): Promise<void> {
  await tx.hostResponse.updateMany({
    where: { bookingId, respondedAt: null },
    data: { respondedAt: at },
  });
  await answerInquiry(tx, conversationId, at);
}
