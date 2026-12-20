import { Injectable, NotFoundException } from '@nestjs/common';
import { toDate, toDay, type StayQuote } from '@beeana/shared';
import type { BookingStatus, Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { quoteStay, type PricedListing, type PricingRules } from './quote-stay.js';

type Db = Prisma.TransactionClient | PrismaService;

/** Booking được tính là đã dùng một suất khuyến mãi khai trương (booking bị hủy thì trả lại suất) */
const PROMO_USED_STATUSES: BookingStatus[] = ['CONFIRMED', 'COMPLETED'];

/** Các cột cần để tính giá, dùng trong `select` của Prisma */
export const pricingSelect = {
  currency: true,
  basePrice: true,
  weeklyDiscountPercent: true,
  monthlyDiscountPercent: true,
  newListingPromoEnabled: true,
  _count: { select: { bookings: { where: { status: { in: PROMO_USED_STATUSES } } } } },
} satisfies Prisma.ListingSelect;

export type PricingRow = Prisma.ListingGetPayload<{ select: typeof pricingSelect }>;

export function toPricedListing(row: PricingRow): PricedListing {
  if (row.basePrice === null) {
    // Listing chỉ được xuất bản khi đã qua bước giá
    throw new Error('Listing has no base price');
  }
  return {
    currency: row.currency,
    basePrice: Number(row.basePrice),
    weeklyDiscountPercent: row.weeklyDiscountPercent,
    monthlyDiscountPercent: row.monthlyDiscountPercent,
    newListingPromoEnabled: row.newListingPromoEnabled,
    confirmedBookings: row._count.bookings,
  };
}

/**
 * Tính giá dùng chung cho tìm kiếm, trang chi tiết và đặt phòng (GĐ 4). Các hàm nhận `db` để
 * đặt phòng gọi được bên trong transaction đã khóa listing.
 */
@Injectable()
export class PricingService {
  constructor(private readonly settings: SettingsService) {}

  async rules(): Promise<PricingRules> {
    const [weeklyMinNights, monthlyMinNights, newListingPromo] = await Promise.all([
      this.settings.get('discount.weeklyMinNights'),
      this.settings.get('discount.monthlyMinNights'),
      this.settings.get('discount.newListingPromo'),
    ]);
    return { weeklyMinNights, monthlyMinNights, newListingPromo };
  }

  /** Giá riêng theo ngày của nhiều listing trong các đêm từ `checkIn` tới trước `checkOut` */
  async overrides(
    db: Db,
    listingIds: string[],
    checkIn: string,
    checkOut: string,
  ): Promise<Map<string, Map<string, number>>> {
    const rows =
      listingIds.length === 0
        ? []
        : await db.listingCalendarDay.findMany({
            where: {
              listingId: { in: listingIds },
              date: { gte: toDate(checkIn), lt: toDate(checkOut) },
              priceOverride: { not: null },
            },
            select: { listingId: true, date: true, priceOverride: true },
          });
    const byListing = new Map<string, Map<string, number>>();
    for (const row of rows) {
      const days = byListing.get(row.listingId) ?? new Map<string, number>();
      days.set(toDay(row.date), Number(row.priceOverride));
      byListing.set(row.listingId, days);
    }
    return byListing;
  }

  /**
   * Báo giá một listing. Không kiểm tra lịch trống, số đêm hay quyền xem: việc của nơi gọi.
   * Truy vấn chạy lần lượt: trong một transaction mọi truy vấn đi chung một kết nối, không chạy song song được.
   */
  async quote(db: Db, listingId: string, checkIn: string, checkOut: string): Promise<StayQuote> {
    const row = await db.listing.findUnique({ where: { id: listingId }, select: pricingSelect });
    const rules = await this.rules();
    const overrides = await this.overrides(db, [listingId], checkIn, checkOut);
    if (!row) {
      throw new NotFoundException();
    }
    return quoteStay(toPricedListing(row), rules, checkIn, checkOut, overrides.get(listingId));
  }
}
