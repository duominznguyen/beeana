import { HttpStatus } from '@nestjs/common';
import { ErrorCode, daysBetween, toDate } from '@beeana/shared';
import { AppException } from '../common/errors/app.exception.js';
import type { BookingStatus, Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';

type Db = Prisma.TransactionClient | PrismaService;

/** Booking ở các trạng thái này giữ lịch (khớp ràng buộc "Booking_no_overlap" trong migration) */
export const HOLDING_BOOKING_STATUSES: BookingStatus[] = [
  'AWAITING_PAYMENT',
  'PENDING_HOST_APPROVAL',
  'CONFIRMED',
  'COMPLETED',
];

/** Booking giữ ít nhất một đêm trong khoảng `from`..`to` (tính cả hai ngày) */
export function holdingBookings(db: Db, listingId: string, from: Date, to: Date) {
  return db.booking.findMany({
    where: {
      listingId,
      status: { in: HOLDING_BOOKING_STATUSES },
      checkIn: { lte: to },
      checkOut: { gt: from },
    },
    select: { checkIn: true, checkOut: true },
  });
}

export interface AvailabilityOptions {
  /**
   * Khách đang xem trang đặt phòng: booking chờ thanh toán của chính khách này không tính là kín,
   * vì bấm đặt lại thì booking dở đó được thay thế (khách quay lại từ cổng thanh toán).
   */
  guestId?: string;
  now?: Date;
}

/**
 * Booking đang giữ lịch. Booking chờ thanh toán đã quá hạn thì không tính (cron sắp nhả,
 * và đặt phòng mới nhả ngay trong transaction của nó).
 */
function holdingBookingWhere({ guestId, now = new Date() }: AvailabilityOptions): Prisma.BookingWhereInput {
  return {
    status: { in: HOLDING_BOOKING_STATUSES },
    NOT: [
      { status: 'AWAITING_PAYMENT', expiresAt: { lte: now } },
      ...(guestId ? [{ status: 'AWAITING_PAYMENT' as const, guestId }] : []),
    ],
  };
}

/**
 * Điều kiện để listing nhận được kỳ ở từ `checkIn` tới `checkOut`: số đêm trong khoảng
 * tối thiểu/tối đa, không đêm nào bị host chặn hay đã có booking giữ. Ngày trả phòng không phải
 * một đêm của kỳ ở, nên trùng ngày nhận phòng của booking khác vẫn được.
 * Dùng chung cho tìm kiếm, báo giá và đặt phòng (GĐ 4).
 */
export function stayAvailableWhere(
  checkIn: string,
  checkOut: string,
  options: AvailabilityOptions = {},
): Prisma.ListingWhereInput {
  const nights = daysBetween(checkIn, checkOut);
  const start = toDate(checkIn);
  const end = toDate(checkOut);
  return {
    minNights: { lte: nights },
    maxNights: { gte: nights },
    calendarDays: { none: { isBlocked: true, date: { gte: start, lt: end } } },
    bookings: {
      none: { ...holdingBookingWhere(options), checkIn: { lt: end }, checkOut: { gt: start } },
    },
  };
}

/**
 * Kiểm tra một kỳ ở trên một listing, báo lỗi cụ thể: quá số khách, số đêm ngoài khoảng cho phép,
 * hoặc có đêm đã kín.
 */
export async function assertStayBookable(
  db: Db,
  listing: { id: string; maxGuests: number; minNights: number; maxNights: number },
  stay: { checkIn: string; checkOut: string; guests: number },
  options: AvailabilityOptions = {},
): Promise<void> {
  if (stay.guests > listing.maxGuests) {
    throw new AppException(
      ErrorCode.LISTING_GUESTS_EXCEEDED,
      `This listing allows at most ${listing.maxGuests} guests`,
      HttpStatus.BAD_REQUEST,
    );
  }
  const nights = daysBetween(stay.checkIn, stay.checkOut);
  if (nights < listing.minNights || nights > listing.maxNights) {
    throw new AppException(
      ErrorCode.LISTING_NIGHTS_OUT_OF_RANGE,
      `Stays must be ${listing.minNights}–${listing.maxNights} nights`,
      HttpStatus.BAD_REQUEST,
    );
  }
  const available = await db.listing.count({
    where: { id: listing.id, ...stayAvailableWhere(stay.checkIn, stay.checkOut, options) },
  });
  if (available === 0) {
    throw new AppException(
      ErrorCode.LISTING_DATES_UNAVAILABLE,
      'Some of these nights are not available',
      HttpStatus.CONFLICT,
    );
  }
}
