import { Injectable, NotFoundException } from '@nestjs/common';
import {
  RESPONSE_STATS_DAYS,
  SEARCH_PAGE_SIZE,
  SITEMAP_LISTINGS_MAX,
  addDays,
  toDate,
  toDay,
  todayInVietnam,
  type AvailabilityDay,
  type CalendarQuery,
  type ListingAvailability,
  type PublicListingDetail,
  type SearchListingsQuery,
  type SearchResult,
  type SitemapListing,
  type StayQuote,
  type StayQuoteQuery,
} from '@beeana/shared';
import type { Prisma } from '../generated/prisma/client.js';
import { hostResponseStats } from '../hosting/host-response-stats.js';
import { PricingService, pricingSelect, toPricedListing } from '../pricing/pricing.service.js';
import { newListingPromoPercent, quoteStay } from '../pricing/quote-stay.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { assertStayBookable, holdingBookings, stayAvailableWhere } from './listing-availability.js';
import {
  PUBLIC_LISTING_WHERE,
  PublicListingMapper,
  listingCardSelect,
  publicListingSelect,
} from './public-listing.mapper.js';

/**
 * Số listing tối đa xét trong một lần tìm. Giá theo ngày, bộ lọc giá và phân trang được tính trong
 * bộ nhớ trên tập này; khung bản đồ có nhiều listing hơn thì trả `truncated` để web gợi ý phóng to.
 */
const SEARCH_CANDIDATES_MAX = 1000;

const DAY_MS = 86_400_000;

/** Khách tìm và xem listing (G1, G2, G3). Mọi hàm chỉ thấy listing công khai. */
@Injectable()
export class PublicListingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingService,
    private readonly mapper: PublicListingMapper,
    private readonly settings: SettingsService,
  ) {}

  async search(query: SearchListingsQuery): Promise<SearchResult> {
    const hasStay = query.checkIn !== undefined && query.checkOut !== undefined;
    const rows = await this.prisma.listing.findMany({
      where: { AND: [PUBLIC_LISTING_WHERE, ...searchConditions(query)] },
      select: { id: true, ...pricingSelect },
      orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
      take: SEARCH_CANDIDATES_MAX + 1,
    });
    const truncated = rows.length > SEARCH_CANDIDATES_MAX;
    const candidates = rows.slice(0, SEARCH_CANDIDATES_MAX);

    const quotes = new Map<string, StayQuote>();
    if (hasStay) {
      const [rules, overrides] = await Promise.all([
        this.pricing.rules(),
        this.pricing.overrides(
          this.prisma,
          candidates.map((row) => row.id),
          query.checkIn!,
          query.checkOut!,
        ),
      ]);
      for (const row of candidates) {
        quotes.set(
          row.id,
          quoteStay(toPricedListing(row), rules, query.checkIn!, query.checkOut!, overrides.get(row.id)),
        );
      }
    }

    // Lọc giá theo giá mỗi đêm: có ngày thì là giá trung bình mỗi đêm sau giảm giá
    const nightly = (row: (typeof candidates)[number]) => {
      const quote = quotes.get(row.id);
      return quote ? Math.round(quote.total / quote.nights) : Number(row.basePrice);
    };
    const matching = candidates.filter(
      (row) =>
        (query.priceMin === undefined || nightly(row) >= query.priceMin) &&
        (query.priceMax === undefined || nightly(row) <= query.priceMax),
    );

    const start = (query.page - 1) * SEARCH_PAGE_SIZE;
    const pageIds = matching.slice(start, start + SEARCH_PAGE_SIZE).map((row) => row.id);
    const cards = await this.cards(pageIds);
    return {
      items: pageIds.flatMap((id) => {
        const card = cards.get(id);
        return card ? [this.mapper.toCard(card, quotes.get(id) ?? null)] : [];
      }),
      total: matching.length,
      page: query.page,
      pageSize: SEARCH_PAGE_SIZE,
      truncated,
    };
  }

  /** Chỗ ở đang hiển thị cho sitemap: id và lần sửa cuối, mới sửa trước */
  async sitemap(): Promise<SitemapListing[]> {
    const rows = await this.prisma.listing.findMany({
      where: PUBLIC_LISTING_WHERE,
      select: { id: true, updatedAt: true },
      orderBy: { updatedAt: 'desc' },
      take: SITEMAP_LISTINGS_MAX,
    });
    return rows.map((row) => ({ id: row.id, updatedAt: row.updatedAt.toISOString() }));
  }

  async detail(id: string, now = new Date()): Promise<PublicListingDetail> {
    const [row, rules, policies] = await Promise.all([
      this.prisma.listing.findFirst({
        where: { id, ...PUBLIC_LISTING_WHERE },
        select: { ...publicListingSelect, ...pricingSelect },
      }),
      this.pricing.rules(),
      this.settings.get('cancellation.policies'),
    ]);
    if (!row) {
      throw new NotFoundException();
    }
    const since = new Date(now.getTime() - RESPONSE_STATS_DAYS * DAY_MS);
    return this.mapper.toDetail(row, {
      weeklyDiscountMinNights: rules.weeklyMinNights,
      monthlyDiscountMinNights: rules.monthlyMinNights,
      newListingPromoPercent: newListingPromoPercent(toPricedListing(row), rules),
      hostResponse: await hostResponseStats(this.prisma, row.host.id, since, now),
      cancellationRule: policies[row.cancellationPolicy],
    });
  }

  /** Lịch trống: đủ từng ngày từ `from` tới `to`. Ngày đã qua tính là không trống. */
  async availability(id: string, query: CalendarQuery): Promise<ListingAvailability> {
    const listing = await this.prisma.listing.findFirst({
      where: { id, ...PUBLIC_LISTING_WHERE },
      select: { currency: true, basePrice: true, minNights: true, maxNights: true },
    });
    if (!listing) {
      throw new NotFoundException();
    }
    const from = toDate(query.from);
    const to = toDate(query.to);
    const [rows, bookings] = await Promise.all([
      this.prisma.listingCalendarDay.findMany({
        where: { listingId: id, date: { gte: from, lte: to } },
        select: { date: true, isBlocked: true, priceOverride: true },
      }),
      holdingBookings(this.prisma, id, from, to),
    ]);

    const unavailable = new Set<string>();
    const prices = new Map<string, number>();
    for (const row of rows) {
      if (row.isBlocked) {
        unavailable.add(toDay(row.date));
      }
      if (row.priceOverride !== null) {
        prices.set(toDay(row.date), Number(row.priceOverride));
      }
    }
    for (const booking of bookings) {
      // Ngày trả phòng không phải một đêm của booking
      for (let time = booking.checkIn.getTime(); time < booking.checkOut.getTime(); time += DAY_MS) {
        unavailable.add(toDay(new Date(time)));
      }
    }

    const basePrice = Number(listing.basePrice);
    const today = todayInVietnam();
    const days: AvailabilityDay[] = [];
    for (let date = query.from; date <= query.to; date = addDays(date, 1)) {
      days.push({
        date,
        available: date >= today && !unavailable.has(date),
        price: prices.get(date) ?? basePrice,
      });
    }
    return {
      from: query.from,
      to: query.to,
      currency: listing.currency,
      basePrice,
      minNights: listing.minNights,
      maxNights: listing.maxNights,
      days,
    };
  }

  /** Báo giá một kỳ ở; báo lỗi nếu quá số khách, sai số đêm hoặc có đêm đã kín */
  async quote(id: string, query: StayQuoteQuery): Promise<StayQuote> {
    const listing = await this.prisma.listing.findFirst({
      where: { id, ...PUBLIC_LISTING_WHERE },
      select: { id: true, maxGuests: true, minNights: true, maxNights: true },
    });
    if (!listing) {
      throw new NotFoundException();
    }
    await assertStayBookable(this.prisma, listing, query);
    return this.pricing.quote(this.prisma, id, query.checkIn, query.checkOut);
  }

  /** Dữ liệu thẻ của các listing (vẫn lọc công khai: listing có thể vừa bị ẩn) */
  private async cards(ids: string[]) {
    if (ids.length === 0) {
      return new Map();
    }
    const rows = await this.prisma.listing.findMany({
      where: { id: { in: ids }, ...PUBLIC_LISTING_WHERE },
      select: listingCardSelect,
    });
    return new Map(rows.map((row) => [row.id, row]));
  }
}

/** Điều kiện lọc của tìm kiếm (ngoài điều kiện công khai) */
function searchConditions(query: SearchListingsQuery): Prisma.ListingWhereInput[] {
  const conditions: Prisma.ListingWhereInput[] = [];
  if (query.bbox) {
    const [west, south, east, north] = query.bbox;
    // Lọc trên vị trí gần đúng: lọc trên vị trí thật thì thu nhỏ khung là dò ra được nhà
    conditions.push({
      approxLatitude: { gte: south, lte: north },
      approxLongitude: { gte: west, lte: east },
    });
  }
  if (query.guests !== undefined) {
    conditions.push({ maxGuests: { gte: query.guests } });
  }
  if (query.roomTypes) {
    conditions.push({ roomType: { in: query.roomTypes } });
  }
  if (query.cancellationPolicies) {
    conditions.push({ cancellationPolicy: { in: query.cancellationPolicies } });
  }
  if (query.minBedrooms) {
    conditions.push({ bedrooms: { gte: query.minBedrooms } });
  }
  if (query.minBeds) {
    conditions.push({ beds: { gte: query.minBeds } });
  }
  if (query.minBathrooms) {
    conditions.push({ bathrooms: { gte: query.minBathrooms } });
  }
  if (query.instantBook) {
    conditions.push({ instantBook: true });
  }
  if (query.superhost) {
    conditions.push({ host: { isSuperhost: true } });
  }
  for (const key of query.amenities ?? []) {
    conditions.push({ amenities: { some: { amenity: { key, isActive: true } } } });
  }
  if (query.checkIn !== undefined && query.checkOut !== undefined) {
    conditions.push(stayAvailableWhere(query.checkIn, query.checkOut));
  }
  return conditions;
}
