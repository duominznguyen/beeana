import {
  nextSuperhostEvaluation,
  responseTimeBucket,
  superhostMeets,
  type SuperhostCriteria,
  type SuperhostStats,
} from '@beeana/shared';
import { toResponseStats } from './host-response-stats.js';
import { cancellationRate, superhostPeriod } from './superhost.service.js';

const criteria: SuperhostCriteria = {
  minRatingAvg: 4.8,
  minCompletedStays: 10,
  altMinStays: 3,
  altMinNights: 100,
  maxCancellationRate: 0.01,
  minResponseRate: 0.9,
};

const strong: SuperhostStats = {
  ratingAvg: 4.9,
  reviewCount: 10,
  completedStays: 10,
  totalNights: 30,
  cancellationRate: 0,
  responseRate: 0.95,
};

describe('superhostPeriod', () => {
  it('covers the 12 months before the evaluation day', () => {
    expect(superhostPeriod('2027-01-01')).toEqual({ start: '2026-01-01', end: '2026-12-31' });
    expect(superhostPeriod('2026-12-24')).toEqual({ start: '2025-12-24', end: '2026-12-23' });
  });

  it('moves a leap day back to 28 February', () => {
    expect(superhostPeriod('2028-02-29')).toEqual({ start: '2027-02-28', end: '2028-02-28' });
  });
});

describe('cancellationRate', () => {
  it('divides host cancellations by bookings confirmed in the period', () => {
    expect(cancellationRate(0, 0)).toBe(0);
    expect(cancellationRate(1, 50)).toBe(0.02);
  });

  it('never exceeds 1 when the cancelled bookings were confirmed earlier', () => {
    expect(cancellationRate(2, 0)).toBe(1);
    expect(cancellationRate(3, 1)).toBe(1);
  });
});

describe('superhostMeets', () => {
  it('passes a host meeting every criterion', () => {
    expect(superhostMeets(strong, criteria)).toEqual({
      rating: true,
      stays: true,
      cancellation: true,
      response: true,
    });
  });

  it('accepts fewer, longer stays instead of ten', () => {
    expect(superhostMeets({ ...strong, completedStays: 3, totalNights: 100 }, criteria).stays).toBe(true);
    expect(superhostMeets({ ...strong, completedStays: 3, totalNights: 99 }, criteria).stays).toBe(false);
    expect(superhostMeets({ ...strong, completedStays: 2, totalNights: 200 }, criteria).stays).toBe(false);
  });

  it('fails without reviews, at the cancellation limit or below the response rate', () => {
    const meets = superhostMeets(
      { ...strong, ratingAvg: null, cancellationRate: 0.01, responseRate: 0.89 },
      criteria,
    );
    expect(meets).toEqual({ rating: false, stays: true, cancellation: false, response: false });
  });

  it('counts a host with nothing to answer as responsive', () => {
    expect(superhostMeets({ ...strong, responseRate: null }, criteria).response).toBe(true);
  });
});

describe('nextSuperhostEvaluation', () => {
  it('is the first day of the next quarter', () => {
    expect(nextSuperhostEvaluation('2026-12-23')).toBe('2027-01-01');
    expect(nextSuperhostEvaluation('2027-01-01')).toBe('2027-04-01');
    expect(nextSuperhostEvaluation('2027-03-31')).toBe('2027-04-01');
    expect(nextSuperhostEvaluation('2027-07-15')).toBe('2027-10-01');
  });
});

describe('response stats', () => {
  it('buckets the median response time', () => {
    expect(responseTimeBucket(5)).toBe('WITHIN_HOUR');
    expect(responseTimeBucket(60)).toBe('WITHIN_HOUR');
    expect(responseTimeBucket(61)).toBe('WITHIN_HOURS');
    expect(responseTimeBucket(12 * 60)).toBe('WITHIN_HOURS');
    expect(responseTimeBucket(24 * 60)).toBe('WITHIN_DAY');
    expect(responseTimeBucket(24 * 60 + 1)).toBe('DAYS');
  });

  it('has no rate or time without anything to answer', () => {
    expect(toResponseStats(undefined)).toEqual({ responseRate: null, responseTime: null });
    expect(toResponseStats({ total: 0, responded: 0, medianMinutes: null })).toEqual({
      responseRate: null,
      responseTime: null,
    });
  });

  it('has a rate but no time when the host never answered', () => {
    expect(toResponseStats({ total: 4, responded: 0, medianMinutes: null })).toEqual({
      responseRate: 0,
      responseTime: null,
    });
    expect(toResponseStats({ total: 4, responded: 3, medianMinutes: 90 })).toEqual({
      responseRate: 0.75,
      responseTime: 'WITHIN_HOURS',
    });
  });
});
