import {
  daysBetween,
  eachNight,
  type DiscountType,
  type StayDiscount,
  type StayQuote,
} from '@beeana/shared';

/*
 * Cách tính giá (docs/FEATURES.md mục 5):
 *   tạm tính  = tổng giá các đêm (giá riêng của ngày nếu có, không thì giá gốc)
 *   giảm giá  = MỨC CAO NHẤT trong các mức đủ điều kiện (tuần / tháng / khai trương), không cộng dồn
 *   khách trả = tạm tính − giảm giá
 * Không có phí dịch vụ phía khách, không có phí dọn dẹp. Tiền là số nguyên (VND).
 * Phí host và tiền host nhận được tính khi đặt phòng (GĐ 4), từ `total` ở đây.
 */

/** Các trường của listing cần để tính giá */
export interface PricedListing {
  currency: string;
  basePrice: number;
  weeklyDiscountPercent: number | null;
  monthlyDiscountPercent: number | null;
  newListingPromoEnabled: boolean;
  /** Số booking đã xác nhận hoặc đã hoàn thành: khuyến mãi khai trương chỉ cho vài booking đầu */
  confirmedBookings: number;
}

/** Cấu hình hệ thống (SystemSetting) */
export interface PricingRules {
  weeklyMinNights: number;
  monthlyMinNights: number;
  newListingPromo: { percent: number; bookings: number };
}

/** Hai mức giảm bằng nhau thì chọn theo thứ tự này */
const TIE_ORDER: DiscountType[] = ['MONTHLY', 'WEEKLY', 'NEW_LISTING'];

/** Phần trăm khuyến mãi khai trương nếu listing còn suất, không thì null */
export function newListingPromoPercent(listing: PricedListing, rules: PricingRules): number | null {
  const { percent, bookings } = rules.newListingPromo;
  return listing.newListingPromoEnabled && listing.confirmedBookings < bookings && percent > 0
    ? percent
    : null;
}

/** Mức giảm được áp dụng cho kỳ ở `nights` đêm (mức cao nhất), hoặc null */
export function bestDiscount(
  listing: PricedListing,
  rules: PricingRules,
  nights: number,
): { type: DiscountType; percent: number } | null {
  const percents: Record<DiscountType, number | null> = {
    MONTHLY: nights >= rules.monthlyMinNights ? listing.monthlyDiscountPercent : null,
    WEEKLY: nights >= rules.weeklyMinNights ? listing.weeklyDiscountPercent : null,
    NEW_LISTING: newListingPromoPercent(listing, rules),
  };
  let best: { type: DiscountType; percent: number } | null = null;
  for (const type of TIE_ORDER) {
    const percent = percents[type];
    if (percent !== null && percent > 0 && (best === null || percent > best.percent)) {
      best = { type, percent };
    }
  }
  return best;
}

/**
 * Giá kỳ ở từ `checkIn` tới `checkOut`. `overrides`: giá riêng theo ngày ("YYYY-MM-DD" → giá).
 * Không kiểm tra lịch trống hay số đêm tối thiểu: việc đó thuộc về nơi gọi.
 */
export function quoteStay(
  listing: PricedListing,
  rules: PricingRules,
  checkIn: string,
  checkOut: string,
  overrides: ReadonlyMap<string, number> = new Map(),
): StayQuote {
  const nights = daysBetween(checkIn, checkOut);
  if (nights < 1) {
    throw new RangeError(`checkOut must be after checkIn (${checkIn} → ${checkOut})`);
  }
  const nightlyRates = eachNight(checkIn, checkOut).map((date) => ({
    date,
    price: overrides.get(date) ?? listing.basePrice,
  }));
  const subtotal = nightlyRates.reduce((sum, night) => sum + night.price, 0);
  const best = bestDiscount(listing, rules, nights);
  const discount: StayDiscount | null = best && {
    ...best,
    amount: Math.round((subtotal * best.percent) / 100),
  };
  return {
    checkIn,
    checkOut,
    nights,
    currency: listing.currency,
    nightlyRates,
    subtotal,
    discount,
    total: subtotal - (discount?.amount ?? 0),
  };
}
