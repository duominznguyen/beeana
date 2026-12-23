import { z } from 'zod';
import { daysBetween } from './dates.js';
import type { GeoBounds, GeoPosition } from './geocoding.js';
import type { HostResponseStats } from './hosting.js';
import { todayInVietnam } from './identity.js';
import {
  CANCELLATION_POLICIES,
  LISTING_MAX_BATHROOMS,
  LISTING_MAX_GUESTS,
  LISTING_MAX_NIGHTS,
  LISTING_MAX_ROOMS,
  LISTING_PRICE_MAX,
  ROOM_TYPES,
  dateField,
  type AmenityGroupDto,
  type CancellationPolicy,
  type ListingPhotoDto,
  type ListingRoomDto,
  type PropertyType,
  type RoomType,
} from './listings.js';
import type { CancellationRule } from './settings.js';
import type { PublicProfile } from './users.js';
import { ValidationMessage as M } from './validation.js';

/*
 * Khách tìm và xem listing (G1, G2, G3) và báo giá một kỳ ở.
 * Mọi dữ liệu ở đây là công khai: chỉ có vị trí gần đúng, không có địa chỉ chính xác.
 */

export const SEARCH_PAGE_SIZE = 18;
export const SEARCH_MAX_PAGE = 50;
export const SEARCH_AMENITIES_MAX = 20;
/**
 * Bán kính vòng tròn vị trí trên trang chi tiết. Phải lớn hơn độ lệch tối đa của vị trí gần đúng
 * (400 m) để vị trí thật luôn nằm trong vòng tròn.
 */
export const APPROX_LOCATION_RADIUS_METERS = 500;

/** Khung bản đồ dạng "tây,nam,đông,bắc" → GeoBounds; null nếu sai */
export function parseBounds(value: string): GeoBounds | null {
  const parts = value.split(',');
  if (parts.length !== 4 || parts.some((part) => part.trim() === '')) {
    return null;
  }
  const [west, south, east, north] = parts.map(Number) as GeoBounds;
  const valid =
    [west, south, east, north].every(Number.isFinite) &&
    west >= -180 &&
    east <= 180 &&
    south >= -90 &&
    north <= 90 &&
    west < east &&
    south < north;
  return valid ? [west, south, east, north] : null;
}

/** GeoBounds → "tây,nam,đông,bắc", làm tròn 5 chữ số (khoảng 1 m) cho URL gọn */
export function formatBounds(bounds: GeoBounds): string {
  return bounds.map((value) => Number(value.toFixed(5))).join(',');
}

const boundsField = z.string().transform((value, ctx) => {
  const bounds = parseBounds(value);
  if (!bounds) {
    ctx.addIssue({ code: 'custom', message: M.outOfRange });
    return z.NEVER;
  }
  return bounds;
});

/** Danh sách trong query string: "a,b" hoặc lặp key (?a=x&a=y, Express trả về mảng) */
const listField = <T extends z.ZodType<string>>(item: T, max: number) =>
  z.preprocess(
    (value) => {
      if (value === undefined) {
        return undefined;
      }
      const parts = (Array.isArray(value) ? value : [value])
        .flatMap((part) => String(part).split(','))
        .map((part) => part.trim())
        .filter(Boolean);
      return parts.length === 0 ? undefined : [...new Set(parts)];
    },
    z.array(item).max(max, { error: M.outOfRange }).optional(),
  );

/** Số nguyên trong query string (chuỗi → số) */
export const countField = (min: number, max: number) =>
  z.coerce.number().int({ error: M.outOfRange }).min(min, { error: M.outOfRange }).max(max, { error: M.outOfRange });

/** Ngày nhận/trả phòng: có cả hai hoặc không có cả hai; không ở quá khứ; tối đa 365 đêm */
export function refineStay<T extends { checkIn?: string; checkOut?: string }>(schema: z.ZodType<T>) {
  return schema
    .refine((data) => (data.checkIn === undefined) === (data.checkOut === undefined), {
      path: ['checkOut'],
      error: M.required,
    })
    .refine((data) => data.checkIn === undefined || data.checkIn >= todayInVietnam(), {
      path: ['checkIn'],
      error: M.dateInPast,
    })
    .refine(
      (data) => {
        if (data.checkIn === undefined || data.checkOut === undefined) {
          return true;
        }
        const nights = daysBetween(data.checkIn, data.checkOut);
        return nights >= 1 && nights <= LISTING_MAX_NIGHTS;
      },
      { path: ['checkOut'], error: M.dateRangeInvalid },
    );
}

export const searchListingsQuerySchema = refineStay(
  z.object({
    /** Khung bản đồ đang xem; không có thì tìm cả nước */
    bbox: boundsField.optional(),
    checkIn: dateField.optional(),
    checkOut: dateField.optional(),
    guests: countField(1, LISTING_MAX_GUESTS).optional(),
    /** Giá mỗi đêm (VND). Khi có ngày: giá trung bình mỗi đêm sau giảm giá. */
    priceMin: countField(0, LISTING_PRICE_MAX).optional(),
    priceMax: countField(0, LISTING_PRICE_MAX).optional(),
    roomTypes: listField(z.enum(ROOM_TYPES), ROOM_TYPES.length),
    /** Key tiện nghi, listing phải có tất cả */
    amenities: listField(z.string().regex(/^[a-z0-9_]{1,50}$/), SEARCH_AMENITIES_MAX),
    cancellationPolicies: listField(z.enum(CANCELLATION_POLICIES), CANCELLATION_POLICIES.length),
    minBedrooms: countField(0, LISTING_MAX_ROOMS).optional(),
    minBeds: countField(0, LISTING_MAX_ROOMS).optional(),
    minBathrooms: countField(0, LISTING_MAX_BATHROOMS).optional(),
    instantBook: z.stringbool().optional(),
    superhost: z.stringbool().optional(),
    page: countField(1, SEARCH_MAX_PAGE).default(1),
  }),
).refine(
  (data) => data.priceMin === undefined || data.priceMax === undefined || data.priceMin <= data.priceMax,
  { path: ['priceMax'], error: M.outOfRange },
);
export type SearchListingsQuery = z.infer<typeof searchListingsQuerySchema>;

/** Báo giá một kỳ ở (G3, G4) */
export const stayQuoteQuerySchema = refineStay(
  z.object({
    checkIn: dateField,
    checkOut: dateField,
    guests: countField(1, LISTING_MAX_GUESTS).default(1),
  }),
);
export type StayQuoteQuery = z.infer<typeof stayQuoteQuerySchema>;

// Giá

export const DISCOUNT_TYPES = ['WEEKLY', 'MONTHLY', 'NEW_LISTING'] as const;
export type DiscountType = (typeof DISCOUNT_TYPES)[number];

export interface NightlyRate {
  date: string;
  price: number;
}

export interface StayDiscount {
  type: DiscountType;
  percent: number;
  amount: number;
}

/**
 * Giá một kỳ ở, tính ở server. Không có phí dịch vụ phía khách, không có phí dọn dẹp.
 * total = subtotal − discount.amount. nightlyRates có cùng dạng với Booking.nightlyRates (GĐ 4).
 */
export interface StayQuote {
  checkIn: string;
  checkOut: string;
  nights: number;
  currency: string;
  nightlyRates: NightlyRate[];
  subtotal: number;
  /** Chỉ áp dụng mức giảm cao nhất (tuần, tháng hoặc khai trương), không cộng dồn */
  discount: StayDiscount | null;
  total: number;
}

// Dữ liệu trả về

/** Giá một kỳ ở rút gọn cho thẻ kết quả tìm kiếm */
export interface ListingCardStay {
  nights: number;
  subtotal: number;
  discount: StayDiscount | null;
  total: number;
}

/** Một listing trong kết quả tìm kiếm hoặc trong danh sách yêu thích */
export interface ListingCard {
  id: string;
  title: string;
  propertyType: PropertyType;
  roomType: RoomType;
  ward: string | null;
  province: string;
  /** Vị trí gần đúng (lệch vài trăm mét so với vị trí thật) */
  position: GeoPosition;
  /** Vài ảnh đầu tiên, ảnh bìa trước */
  photoUrls: string[];
  maxGuests: number;
  bedrooms: number;
  beds: number;
  bathrooms: number;
  ratingAvg: number | null;
  reviewCount: number;
  hostIsSuperhost: boolean;
  instantBook: boolean;
  currency: string;
  basePrice: number;
  /** Có khi tìm kèm ngày */
  stay: ListingCardStay | null;
}

export interface SearchResult {
  items: ListingCard[];
  /** Tổng số kết quả (tối đa số ứng viên API xét trong một lần tìm) */
  total: number;
  page: number;
  pageSize: number;
  /** Khung bản đồ có nhiều listing hơn số API xét: nên phóng to bản đồ */
  truncated: boolean;
}

/** Trang chi tiết listing (G3): không có địa chỉ chính xác */
export interface PublicListingDetail {
  id: string;
  title: string;
  description: string;
  propertyType: PropertyType;
  roomType: RoomType;
  ward: string | null;
  district: string | null;
  province: string;
  /** Vị trí gần đúng: tâm của vòng tròn trên bản đồ */
  position: GeoPosition;

  maxGuests: number;
  bedrooms: number;
  beds: number;
  bathrooms: number;
  rooms: ListingRoomDto[];
  photos: ListingPhotoDto[];
  /** Chỉ các tiện nghi listing có, theo nhóm */
  amenities: AmenityGroupDto[];

  currency: string;
  basePrice: number;
  weeklyDiscountPercent: number | null;
  monthlyDiscountPercent: number | null;
  /** Số đêm tối thiểu để được giảm giá theo tuần / theo tháng */
  weeklyDiscountMinNights: number;
  monthlyDiscountMinNights: number;
  /** Khuyến mãi khai trương còn suất (phần trăm giảm), null nếu không có */
  newListingPromoPercent: number | null;

  instantBook: boolean;
  minNights: number;
  maxNights: number;
  cancellationPolicy: CancellationPolicy;
  /** Quy tắc hiện hành của chính sách hủy */
  cancellationRule: CancellationRule;
  checkInStartTime: string | null;
  checkInEndTime: string | null;
  checkOutTime: string | null;
  petsAllowed: boolean;
  smokingAllowed: boolean;
  eventsAllowed: boolean;
  additionalRules: string | null;

  ratingAvg: number | null;
  reviewCount: number;
  /** Tỷ lệ/thời gian phản hồi tính trên 30 ngày gần nhất */
  host: PublicProfile & HostResponseStats;
  publishedAt: string;
}

export interface AvailabilityDay {
  date: string;
  /** Không phân biệt ngày host chặn với ngày đã có khách */
  available: boolean;
  /** Giá đêm đó (giá riêng của ngày nếu có, không thì giá gốc) */
  price: number;
}

/** Lịch trống của listing cho khách: đủ từng ngày từ `from` tới `to` */
export interface ListingAvailability {
  from: string;
  to: string;
  currency: string;
  basePrice: number;
  minNights: number;
  maxNights: number;
  days: AvailabilityDay[];
}

/** Tối đa số chỗ ở trong sitemap (một file sitemap nhận tối đa 50.000 URL, chừa chỗ cho trang khác) */
export const SITEMAP_LISTINGS_MAX = 45_000;

/** Một chỗ ở đang hiển thị, cho sitemap.xml của web */
export interface SitemapListing {
  id: string;
  /** Lần sửa cuối (ISO) */
  updatedAt: string;
}
