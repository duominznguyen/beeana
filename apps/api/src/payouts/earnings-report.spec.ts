import type { UpcomingPayout } from '@beeana/shared';
import { describe, expect, it } from 'vitest';
import { buildEarnings, vietnamYearMonth } from './earnings-report.js';

const nha = { id: 'l1', title: 'Nhà gỗ' };
const canHo = { id: 'l2', title: 'Căn hộ' };

function upcoming(listing: { id: string; title: string }, expectedAt: string, amount: number, held = false) {
  return {
    bookingId: expectedAt,
    code: 'BNA0000001',
    listing,
    guestName: 'Khoa',
    checkIn: '2027-01-04',
    checkOut: '2027-01-06',
    amount,
    currency: 'VND',
    expectedAt,
    held,
  } satisfies UpcomingPayout;
}

describe('vietnamYearMonth', () => {
  it('uses the Vietnam calendar', () => {
    expect(vietnamYearMonth(new Date('2026-12-31T16:59:00Z'))).toEqual({ year: 2026, month: 12 });
    expect(vietnamYearMonth(new Date('2026-12-31T17:00:00Z'))).toEqual({ year: 2027, month: 1 });
  });
});

describe('buildEarnings', () => {
  const report = buildEarnings({
    year: 2027,
    currentYear: 2027,
    currency: 'VND',
    paid: [
      { listing: nha, amount: 1_000_000, paidAt: new Date('2027-01-10T03:00:00Z') },
      { listing: canHo, amount: 500_000, paidAt: new Date('2027-01-31T18:00:00Z') },
      { listing: nha, amount: 700_000, paidAt: new Date('2026-12-31T16:00:00Z') },
    ],
    upcoming: [
      upcoming(nha, '2027-01-20T07:00:00.000Z', 300_000, true),
      upcoming(canHo, '2027-03-05T07:00:00.000Z', 200_000),
      upcoming(nha, '2028-01-05T07:00:00.000Z', 900_000),
    ],
    hasPayoutMethod: false,
    upcomingLimit: 2,
  });

  it('groups paid and upcoming money by Vietnam month of the year asked for', () => {
    expect(report.months[0]).toEqual({ month: 1, paid: 1_000_000, upcoming: 300_000 });
    // 18:00 UTC ngày 31/1 là ngày 1/2 giờ Việt Nam
    expect(report.months[1]).toEqual({ month: 2, paid: 500_000, upcoming: 0 });
    expect(report.months[2]).toEqual({ month: 3, paid: 0, upcoming: 200_000 });
    expect(report.totals).toEqual({ paid: 1_500_000, upcoming: 1_400_000, held: 300_000 });
  });

  it('lists every year with money and sorts listings by total', () => {
    expect(report.years).toEqual([2028, 2027, 2026]);
    expect(report.byListing).toEqual([
      { listing: nha, paid: 1_000_000, upcoming: 300_000, stays: 2 },
      { listing: canHo, paid: 500_000, upcoming: 200_000, stays: 2 },
    ]);
    expect(report.upcoming.map((item) => item.expectedAt)).toEqual([
      '2027-01-20T07:00:00.000Z',
      '2027-03-05T07:00:00.000Z',
    ]);
  });
});
