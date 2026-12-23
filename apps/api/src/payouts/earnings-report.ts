import {
  todayInVietnam,
  type EarningsByListing,
  type HostEarnings,
  type UpcomingPayout,
} from '@beeana/shared';

/*
 * Dựng báo cáo thu nhập từ các khoản đã chi và sắp chi. Hàm thuần: nhóm theo tháng/năm giờ Việt Nam,
 * nên một khoản chi lúc 23:30 ngày 31/12 giờ Việt Nam vẫn thuộc năm cũ.
 */

export interface PaidPayout {
  listing: { id: string; title: string };
  amount: number;
  paidAt: Date;
}

/** Năm và tháng (1–12) theo giờ Việt Nam */
export function vietnamYearMonth(instant: Date): { year: number; month: number } {
  const [year, month] = todayInVietnam(instant).split('-').map(Number);
  return { year, month };
}

export interface EarningsInput {
  year: number;
  /** Năm hiện tại theo giờ Việt Nam (luôn có trong danh sách năm) */
  currentYear: number;
  currency: string;
  paid: PaidPayout[];
  /** Mọi khoản chưa chi, cũ nhất trước */
  upcoming: UpcomingPayout[];
  hasPayoutMethod: boolean;
  /** Số khoản sắp nhận trả về trong danh sách */
  upcomingLimit: number;
}

export function buildEarnings(input: EarningsInput): HostEarnings {
  const months = Array.from({ length: 12 }, (_, index) => ({ month: index + 1, paid: 0, upcoming: 0 }));
  const byListing = new Map<string, EarningsByListing>();
  const years = new Set<number>([input.currentYear]);
  const listingEntry = (listing: { id: string; title: string }) => {
    let entry = byListing.get(listing.id);
    if (!entry) {
      entry = { listing, paid: 0, upcoming: 0, stays: 0 };
      byListing.set(listing.id, entry);
    }
    return entry;
  };

  let paidTotal = 0;
  for (const payout of input.paid) {
    const { year, month } = vietnamYearMonth(payout.paidAt);
    years.add(year);
    if (year !== input.year) {
      continue;
    }
    paidTotal += payout.amount;
    months[month - 1].paid += payout.amount;
    const entry = listingEntry(payout.listing);
    entry.paid += payout.amount;
    entry.stays += 1;
  }

  let upcomingTotal = 0;
  let heldTotal = 0;
  for (const payout of input.upcoming) {
    upcomingTotal += payout.amount;
    if (payout.held) {
      heldTotal += payout.amount;
    }
    const { year, month } = vietnamYearMonth(new Date(payout.expectedAt));
    years.add(year);
    if (year !== input.year) {
      continue;
    }
    months[month - 1].upcoming += payout.amount;
    const entry = listingEntry(payout.listing);
    entry.upcoming += payout.amount;
    entry.stays += 1;
  }

  return {
    year: input.year,
    years: [...years].sort((a, b) => b - a),
    currency: input.currency,
    totals: { paid: paidTotal, upcoming: upcomingTotal, held: heldTotal },
    months,
    byListing: [...byListing.values()].sort(
      (a, b) => b.paid + b.upcoming - (a.paid + a.upcoming) || a.listing.title.localeCompare(b.listing.title),
    ),
    upcoming: input.upcoming.slice(0, input.upcomingLimit),
    hasPayoutMethod: input.hasPayoutMethod,
  };
}
