import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import {
  ErrorCode,
  ValidationMessage,
  todayInVietnam,
  type CalendarDay,
  type CalendarQuery,
  type CalendarUpdateInput,
  type ListingCalendar,
} from '@beeana/shared';
import { AppException } from '../common/errors/app.exception.js';
import type { BookingStatus, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { lockListing } from './listing-locks.js';

type Tx = Prisma.TransactionClient;

/** Booking ở các trạng thái này giữ lịch (khớp ràng buộc "Booking_no_overlap" trong migration) */
export const HOLDING_BOOKING_STATUSES: BookingStatus[] = [
  'AWAITING_PAYMENT',
  'PENDING_HOST_APPROVAL',
  'CONFIRMED',
  'COMPLETED',
];

const DAY_MS = 86_400_000;

/** "YYYY-MM-DD" → Date lúc 00:00 UTC (cách Prisma đọc/ghi cột @db.Date) */
function toDate(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

function toDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Lịch & giá theo ngày (H3). Chỉ lưu những ngày có thiết lập riêng; ngày không có bản ghi là
 * đang mở và tính giá gốc. Đặt phòng (GĐ 3) phải khóa listing FOR UPDATE như ở đây, để việc chặn
 * ngày và việc giữ ngày cho booking không chạy chồng lên nhau.
 */
@Injectable()
export class ListingCalendarService {
  constructor(private readonly prisma: PrismaService) {}

  async get(hostId: string, listingId: string, query: CalendarQuery): Promise<ListingCalendar> {
    const listing = await this.prisma.listing.findFirst({
      where: { id: listingId, hostId },
      select: { currency: true, basePrice: true, minNights: true, maxNights: true },
    });
    if (!listing) {
      throw new NotFoundException();
    }
    const from = toDate(query.from);
    const to = toDate(query.to);
    const [rows, bookings] = await Promise.all([
      this.prisma.listingCalendarDay.findMany({
        where: { listingId, date: { gte: from, lte: to } },
      }),
      this.holdingBookings(this.prisma, listingId, from, to),
    ]);

    const days = new Map<string, CalendarDay>();
    for (const row of rows) {
      days.set(toDay(row.date), {
        date: toDay(row.date),
        isBlocked: row.isBlocked,
        priceOverride: row.priceOverride === null ? null : Number(row.priceOverride),
        booked: false,
      });
    }
    for (const booking of bookings) {
      // checkOut không tính là một đêm của booking
      const start = Math.max(booking.checkIn.getTime(), from.getTime());
      const end = Math.min(booking.checkOut.getTime() - DAY_MS, to.getTime());
      for (let time = start; time <= end; time += DAY_MS) {
        const date = toDay(new Date(time));
        const day = days.get(date) ?? { date, isBlocked: false, priceOverride: null, booked: false };
        days.set(date, { ...day, booked: true });
      }
    }

    return {
      from: query.from,
      to: query.to,
      currency: listing.currency,
      basePrice: listing.basePrice === null ? null : Number(listing.basePrice),
      minNights: listing.minNights,
      maxNights: listing.maxNights,
      days: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)),
    };
  }

  /** Chặn/bỏ chặn và đặt giá riêng cho các ngày từ `from` tới `to` */
  async update(
    hostId: string,
    listingId: string,
    input: CalendarUpdateInput,
  ): Promise<ListingCalendar> {
    if (input.from < todayInVietnam()) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, 'Cannot change past dates', HttpStatus.BAD_REQUEST, [
        { path: 'from', message: ValidationMessage.dateInPast },
      ]);
    }
    const from = toDate(input.from);
    const to = toDate(input.to);
    const setBlocked = input.isBlocked !== undefined;
    const setPrice = input.priceOverride !== undefined;
    const isBlocked = input.isBlocked ?? false;
    const price = input.priceOverride == null ? null : BigInt(input.priceOverride);

    await this.prisma.$transaction(async (tx) => {
      const listing = await lockListing(tx, listingId, hostId);
      if (!listing) {
        throw new NotFoundException();
      }
      if (listing.status === 'SUSPENDED') {
        throw new AppException(
          ErrorCode.LISTING_NOT_EDITABLE,
          'Listing is suspended',
          HttpStatus.CONFLICT,
        );
      }
      if (input.isBlocked && (await this.holdingBookings(tx, listingId, from, to)).length > 0) {
        throw new AppException(
          ErrorCode.CALENDAR_DATES_BOOKED,
          'Some of these dates are already booked',
          HttpStatus.CONFLICT,
        );
      }

      // Trường nào không gửi thì giữ nguyên giá trị cũ (ngày mới tạo lấy giá trị mặc định)
      await tx.$executeRaw`
        INSERT INTO "ListingCalendarDay" ("listingId", "date", "isBlocked", "priceOverride", "updatedAt")
        SELECT ${listingId}::uuid, day::date, ${isBlocked}::boolean, ${price}::bigint, now()
        FROM generate_series(${input.from}::date, ${input.to}::date, interval '1 day') AS day
        ON CONFLICT ("listingId", "date") DO UPDATE SET
          "isBlocked" = CASE WHEN ${setBlocked}::boolean THEN EXCLUDED."isBlocked"
                             ELSE "ListingCalendarDay"."isBlocked" END,
          "priceOverride" = CASE WHEN ${setPrice}::boolean THEN EXCLUDED."priceOverride"
                                 ELSE "ListingCalendarDay"."priceOverride" END,
          "updatedAt" = now()`;
      // Ngày không còn thiết lập gì riêng thì xóa, quay về mặc định
      await tx.listingCalendarDay.deleteMany({
        where: { listingId, date: { gte: from, lte: to }, isBlocked: false, priceOverride: null },
      });
    });

    return this.get(hostId, listingId, { from: input.from, to: input.to });
  }

  private holdingBookings(db: Tx | PrismaService, listingId: string, from: Date, to: Date) {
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
}
