import { toDay, type SystemMessageData, type SystemMessageEvent } from '@beeana/shared';
import type { Booking } from '../generated/prisma/client.js';
import { formatDay, formatInstant, formatMoney } from '../notifications/notification-emails.js';

/*
 * Tin nhắn hệ thống: mỗi sự kiện booking (đã qua bước thanh toán) được ghi vào hội thoại giữa khách
 * và host. `data` để web dựng câu theo người xem; `body` là câu tiếng Việt trung tính dự phòng
 * (admin, nơi không dựng được câu).
 */

/** Phần booking cần để ghi tin hệ thống */
export type SystemMessageBooking = Pick<
  Booking,
  'id' | 'code' | 'checkIn' | 'checkOut' | 'guestCount' | 'listingId' | 'guestId' | 'hostId' | 'guestMessage'
>;

/** Chi tiết thêm của sự kiện (tiền hoàn, hạn trả lời, lý do) */
export interface SystemMessageExtra {
  currency?: string;
  refundAmount?: number;
  expiresAt?: string;
  reason?: string | null;
}

export function systemMessageData(
  booking: SystemMessageBooking,
  event: SystemMessageEvent,
  extra: SystemMessageExtra = {},
): SystemMessageData {
  return {
    event,
    bookingId: booking.id,
    code: booking.code,
    checkIn: toDay(booking.checkIn),
    checkOut: toDay(booking.checkOut),
    guestCount: booking.guestCount,
    ...(extra.currency !== undefined && { currency: extra.currency }),
    ...(extra.refundAmount !== undefined && { refundAmount: extra.refundAmount }),
    ...(extra.expiresAt !== undefined && { expiresAt: extra.expiresAt }),
    ...(extra.reason && { reason: extra.reason }),
  };
}

export function systemMessageBody(data: SystemMessageData): string {
  const stay = `${data.code} (${formatDay(data.checkIn)} – ${formatDay(data.checkOut)}, ${data.guestCount} khách)`;
  const money = formatMoney(data.refundAmount ?? 0, data.currency ?? 'VND');
  const reason = data.reason ? ` Lý do: ${data.reason}` : '';
  switch (data.event) {
    case 'BOOKING_REQUESTED':
      return `Khách đã gửi yêu cầu đặt phòng ${stay}.${
        data.expiresAt ? ` Chủ nhà cần trả lời trước ${formatInstant(data.expiresAt)}.` : ''
      }`;
    case 'BOOKING_CONFIRMED':
      return `Đặt phòng ${stay} đã được xác nhận.`;
    case 'REQUEST_ACCEPTED':
      return `Chủ nhà đã chấp nhận yêu cầu đặt phòng ${stay}. Đặt phòng đã được xác nhận.`;
    case 'REQUEST_DECLINED':
      return `Chủ nhà đã từ chối yêu cầu đặt phòng ${stay}.${reason}`;
    case 'REQUEST_EXPIRED':
      return `Yêu cầu đặt phòng ${stay} đã hết hạn vì chủ nhà chưa trả lời.`;
    case 'REQUEST_WITHDRAWN':
      return `Khách đã rút yêu cầu đặt phòng ${stay}.${reason}`;
    case 'CANCELLED_BY_GUEST':
      return `Khách đã hủy đặt phòng ${stay}. Số tiền hoàn cho khách: ${money}.${reason}`;
    case 'CANCELLED_BY_HOST':
      return `Chủ nhà đã hủy đặt phòng ${stay}. Khách được hoàn toàn bộ ${money}.${reason}`;
  }
}
