import { todayInVietnam, type ConversationRole, type MessageDto } from "@beeana/shared";

/*
 * Dòng thời gian của một hội thoại ở trình duyệt: tin cũ nhất trước, gộp tin từ nhiều nguồn
 * (trang đầu dựng ở server, "tải tin cũ hơn", sự kiện realtime, phản hồi khi gửi) mà không trùng.
 */

/** Ngày theo giờ Việt Nam ("YYYY-MM-DD") của một mốc thời gian */
export function vietnamDay(iso: string): string {
  return todayInVietnam(new Date(iso));
}

function compareMessages(a: MessageDto, b: MessageDto): number {
  if (a.createdAt !== b.createdAt) {
    return a.createdAt < b.createdAt ? -1 : 1;
  }
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Gộp theo id (bản mới thay bản cũ) rồi xếp theo thời gian gửi, cũ nhất trước */
export function mergeMessages(current: readonly MessageDto[], incoming: readonly MessageDto[]): MessageDto[] {
  const byId = new Map<string, MessageDto>();
  for (const message of current) {
    byId.set(message.id, message);
  }
  for (const message of incoming) {
    byId.set(message.id, message);
  }
  return [...byId.values()].sort(compareMessages);
}

export interface DayGroup {
  day: string;
  messages: MessageDto[];
}

/** Chia tin (đã xếp cũ nhất trước) theo ngày giờ Việt Nam */
export function groupByDay(messages: readonly MessageDto[]): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const message of messages) {
    const day = vietnamDay(message.createdAt);
    const last = groups.at(-1);
    if (last?.day === day) {
      last.messages.push(message);
    } else {
      groups.push({ day, messages: [message] });
    }
  }
  return groups;
}

/**
 * Tin của người xem được đánh dấu "Đã xem": tin cuối cùng của mình gửi trước lúc bên kia đọc,
 * miễn là sau nó bên kia chưa trả lời (đã trả lời thì hiển nhiên đã xem). null nếu không có.
 */
export function seenMarker(
  messages: readonly MessageDto[],
  viewer: ConversationRole,
  counterpartLastReadAt: string | null,
): string | null {
  if (counterpartLastReadAt === null) {
    return null;
  }
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.type !== "USER" || message.sender === null) {
      continue;
    }
    if (message.sender !== viewer) {
      return null;
    }
    if (message.createdAt <= counterpartLastReadAt) {
      return message.id;
    }
  }
  return null;
}

/** Mốc muộn hơn trong hai mốc thời gian ISO (null là chưa có) */
export function laterInstant(a: string | null, b: string | null): string | null {
  if (a === null) {
    return b;
  }
  if (b === null) {
    return a;
  }
  return a > b ? a : b;
}
