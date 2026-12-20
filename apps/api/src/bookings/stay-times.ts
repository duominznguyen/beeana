import { zonedInstant } from '@beeana/shared';

/** Giờ dùng khi listing chưa đặt giờ nhận/trả phòng (listing cũ hoặc dữ liệu thiếu) */
export const DEFAULT_CHECK_IN_TIME = '14:00';
export const DEFAULT_CHECK_OUT_TIME = '12:00';

export interface StayTimeRules {
  timezone: string;
  checkInStartTime: string | null;
  checkOutTime: string | null;
}

/** Giờ nhận phòng và giờ trả phòng của một kỳ ở, theo giờ địa phương của listing */
export function stayInstants(
  listing: StayTimeRules,
  checkIn: string,
  checkOut: string,
): { checkInAt: Date; checkOutAt: Date } {
  return {
    checkInAt: zonedInstant(checkIn, listing.checkInStartTime ?? DEFAULT_CHECK_IN_TIME, listing.timezone),
    checkOutAt: zonedInstant(checkOut, listing.checkOutTime ?? DEFAULT_CHECK_OUT_TIME, listing.timezone),
  };
}
