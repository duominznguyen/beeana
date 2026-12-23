import { describe, expect, it } from 'vitest';
import { bookingReviewState, reviewData, reviewStatus, type ReviewRow } from './review-state.js';

const now = new Date('2027-01-10T00:00:00Z');
const deadline = new Date('2027-01-20T00:00:00Z');

function review(
  type: ReviewRow['type'],
  publishedAt: Date | null = null,
  hiddenAt: Date | null = null,
): ReviewRow {
  return {
    id: type,
    type,
    overallRating: 5,
    cleanlinessRating: type === 'GUEST_TO_HOST' ? 4 : null,
    accuracyRating: type === 'GUEST_TO_HOST' ? 5 : null,
    communicationRating: type === 'GUEST_TO_HOST' ? 5 : null,
    locationRating: type === 'GUEST_TO_HOST' ? 3 : null,
    checkInRating: type === 'GUEST_TO_HOST' ? 5 : null,
    valueRating: type === 'GUEST_TO_HOST' ? 4 : null,
    comment: 'Tốt',
    response: null,
    respondedAt: null,
    publishedAt,
    hiddenAt,
  };
}

describe('reviewStatus', () => {
  const completed = { status: 'COMPLETED' as const, reviewDeadlineAt: deadline };

  it('is not open before the stay completes', () => {
    expect(reviewStatus({ status: 'CONFIRMED', reviewDeadlineAt: null }, null, now)).toBe('NOT_YET');
    expect(reviewStatus({ status: 'COMPLETED', reviewDeadlineAt: null }, null, now)).toBe('NOT_YET');
  });

  it('is open until the deadline, then closed for whoever did not write', () => {
    expect(reviewStatus(completed, null, now)).toBe('OPEN');
    expect(reviewStatus(completed, null, deadline)).toBe('CLOSED');
  });

  it('follows the own review once written', () => {
    expect(reviewStatus(completed, { publishedAt: null }, now)).toBe('SUBMITTED');
    expect(reviewStatus(completed, { publishedAt: now }, now)).toBe('PUBLISHED');
  });
});

describe('bookingReviewState', () => {
  it('hides the other side until it is published but says it was written', () => {
    const state = bookingReviewState(
      { status: 'COMPLETED', reviewDeadlineAt: deadline, reviews: [review('GUEST_TO_HOST')] },
      'host',
      now,
    );
    expect(state).toMatchObject({ status: 'OPEN', mine: null, theirs: null, counterpartSubmitted: true });
  });

  it('lets the author edit until the deadline', () => {
    const booking = {
      status: 'COMPLETED' as const,
      reviewDeadlineAt: deadline,
      reviews: [review('GUEST_TO_HOST')],
    };
    expect(bookingReviewState(booking, 'guest', now)).toMatchObject({ status: 'SUBMITTED', editable: true });
    expect(bookingReviewState(booking, 'guest', deadline)).toMatchObject({
      status: 'SUBMITTED',
      editable: false,
    });
  });

  it('shows both reviews with the guest criteria once published', () => {
    const state = bookingReviewState(
      {
        status: 'COMPLETED',
        reviewDeadlineAt: deadline,
        reviews: [review('GUEST_TO_HOST', now), review('HOST_TO_GUEST', now)],
      },
      'host',
      now,
    );
    expect(state.status).toBe('PUBLISHED');
    expect(state.mine).toMatchObject({ type: 'HOST_TO_GUEST', categories: null });
    expect(state.theirs).toMatchObject({
      type: 'GUEST_TO_HOST',
      categories: { cleanliness: 4, accuracy: 5, communication: 5, location: 3, checkIn: 5, value: 4 },
    });
    expect(state.counterpartSubmitted).toBe(false);
  });

  it('keeps a hidden review readable for its author but not for the other side', () => {
    const booking = {
      status: 'COMPLETED' as const,
      reviewDeadlineAt: deadline,
      reviews: [review('GUEST_TO_HOST', now, now), review('HOST_TO_GUEST', now)],
    };
    expect(bookingReviewState(booking, 'guest', now).mine).toMatchObject({ hidden: true, comment: 'Tốt' });
    expect(bookingReviewState(booking, 'host', now).theirs).toMatchObject({
      hidden: true,
      comment: '',
      categories: null,
    });
    expect(bookingReviewState(booking, 'host', now).mine).toMatchObject({ hidden: false });
  });
});

describe('reviewData', () => {
  it('keeps only the fields each side writes', () => {
    const guest = {
      overallRating: 5,
      cleanlinessRating: 4,
      accuracyRating: 5,
      communicationRating: 5,
      locationRating: 3,
      checkInRating: 5,
      valueRating: 4,
      comment: 'Tốt',
    };
    expect(reviewData('guest', guest)).toEqual(guest);
    expect(reviewData('host', guest)).toEqual({ overallRating: 5, comment: 'Tốt' });
  });
});
