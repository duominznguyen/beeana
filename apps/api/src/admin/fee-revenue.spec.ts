import { describe, expect, it } from 'vitest';
import { feeRevenueReport } from './fee-revenue.js';

describe('feeRevenueReport', () => {
  it('splits fees by check-in month into collected (until today) and expected', () => {
    const report = feeRevenueReport({
      year: 2027,
      currentYear: 2027,
      today: '2027-03-15',
      yearsWithData: [2026, 2027],
      days: [
        { checkIn: '2027-01-31', hostFee: 150_000 },
        { checkIn: '2027-03-15', hostFee: 90_000 },
        { checkIn: '2027-03-16', hostFee: 60_000 },
        { checkIn: '2027-12-01', hostFee: 300_000 },
      ],
    });
    expect(report.months[0]).toEqual({ month: 1, collected: 150_000, expected: 0 });
    expect(report.months[2]).toEqual({ month: 3, collected: 90_000, expected: 60_000 });
    expect(report.months[11]).toEqual({ month: 12, collected: 0, expected: 300_000 });
    expect(report.months).toHaveLength(12);
    expect(report.totals).toEqual({ collected: 240_000, expected: 360_000 });
    expect(report.years).toEqual([2027, 2026]);
  });

  it('always offers the current year and ignores days of other years', () => {
    const report = feeRevenueReport({
      year: 2026,
      currentYear: 2027,
      today: '2027-01-02',
      yearsWithData: [2026],
      days: [{ checkIn: '2027-01-01', hostFee: 1 }],
    });
    expect(report.years).toEqual([2027, 2026]);
    expect(report.totals).toEqual({ collected: 0, expected: 0 });
  });
});
