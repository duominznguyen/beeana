import { MESSAGE_PREVIEW_LENGTH } from '@beeana/shared';

/*
 * Thông báo tin nhắn mới (C4): mỗi hội thoại chỉ có một thông báo cho chuỗi tin người nhận chưa đọc,
 * và chỉ một email cho chuỗi đó, gửi sau một lúc nếu người nhận vẫn chưa mở hội thoại
 * (hai người đang chat trực tiếp thì không ai nhận email).
 */

export type MessageNotificationDecision =
  /** Chuỗi chưa đọc mới: thay thông báo cũ của hội thoại bằng thông báo mới, hẹn gửi email */
  | { kind: 'start' }
  /** Thêm tin vào thông báo đang chưa đọc: tăng số tin, đổi đoạn trích, không gửi thêm email */
  | { kind: 'update'; notificationId: string; count: number }
  /**
   * Người nhận còn tin chưa đọc nhưng không có thông báo nào đang chờ (chuỗi bắt đầu bằng lời nhắn
   * kèm yêu cầu đặt phòng, đã có thông báo đặt phòng riêng; hoặc đã bấm đọc thông báo mà chưa mở
   * hội thoại): tạo thông báo nhưng không gửi email.
   */
  | { kind: 'silent' };

export function decideMessageNotification(input: {
  /** Người nhận đã có tin chưa đọc từ người gửi trước tin này */
  wasUnread: boolean;
  /** Thông báo NEW_MESSAGE chưa đọc của hội thoại, nếu có */
  existing: { id: string; count: number } | null;
}): MessageNotificationDecision {
  if (!input.wasUnread) {
    return { kind: 'start' };
  }
  if (input.existing) {
    return { kind: 'update', notificationId: input.existing.id, count: input.existing.count + 1 };
  }
  return { kind: 'silent' };
}

const graphemes = new Intl.Segmenter('vi', { granularity: 'grapheme' });

/** Đoạn trích một dòng của tin nhắn: gộp khoảng trắng, cắt theo ký tự hiển thị (không cắt đôi dấu) */
export function messagePreview(body: string, maxLength = MESSAGE_PREVIEW_LENGTH): string {
  const text = body.replace(/\s+/g, ' ').trim();
  const parts = [...graphemes.segment(text)];
  if (parts.length <= maxLength) {
    return text;
  }
  return `${parts
    .slice(0, maxLength - 1)
    .map((part) => part.segment)
    .join('')
    .trimEnd()}…`;
}
