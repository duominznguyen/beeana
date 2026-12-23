import {
  REVIEW_CATEGORIES,
  REVIEW_CATEGORY_FIELDS,
  toDay,
  type BookingReview,
  type BookingReviewState,
  type GuestReviewInput,
  type HostReviewInput,
  type ReviewCategoryScores,
  type ReviewNotificationData,
  type ReviewStatus,
} from '@beeana/shared';
import type { NotifiableBooking } from '../bookings/booking-notifications.js';
import type { BookingStatus, Prisma, Review, ReviewType } from '../generated/prisma/client.js';
import type { NotificationEvent } from '../notifications/notifications.service.js';

/*
 * Phần thuần của đánh giá: trạng thái theo người xem, dữ liệu ghi xuống, thông báo.
 */

export type ReviewParty = 'guest' | 'host';

export const reviewSelect = {
  id: true,
  type: true,
  overallRating: true,
  cleanlinessRating: true,
  accuracyRating: true,
  communicationRating: true,
  locationRating: true,
  checkInRating: true,
  valueRating: true,
  comment: true,
  response: true,
  respondedAt: true,
  publishedAt: true,
  hiddenAt: true,
} satisfies Prisma.ReviewSelect;

export type ReviewRow = Pick<Review, keyof typeof reviewSelect>;

/** Loại bài mà mỗi bên viết */
export function reviewTypeOf(party: ReviewParty): ReviewType {
  return party === 'guest' ? 'GUEST_TO_HOST' : 'HOST_TO_GUEST';
}

/** Người được đánh giá trong bài loại `type`: host (khách viết) hoặc khách (host viết) */
export function subjectOf(type: ReviewType): ReviewParty {
  return type === 'GUEST_TO_HOST' ? 'host' : 'guest';
}

export function reviewStatus(
  booking: { status: BookingStatus; reviewDeadlineAt: Date | null },
  mine: { publishedAt: Date | null } | null,
  now: Date,
): ReviewStatus {
  if (booking.status !== 'COMPLETED' || booking.reviewDeadlineAt === null) {
    return 'NOT_YET';
  }
  if (mine) {
    return mine.publishedAt ? 'PUBLISHED' : 'SUBMITTED';
  }
  return now < booking.reviewDeadlineAt ? 'OPEN' : 'CLOSED';
}

export function categoryScores(row: ReviewRow): ReviewCategoryScores | null {
  if (row.type !== 'GUEST_TO_HOST') {
    return null;
  }
  const scores = {} as ReviewCategoryScores;
  for (const category of REVIEW_CATEGORIES) {
    scores[category] = row[REVIEW_CATEGORY_FIELDS[category]] ?? 0;
  }
  return scores;
}

/** Bài của bên kia bị admin ẩn (A7) thì không lộ nhận xét và điểm từng tiêu chí; bài của mình vẫn thấy đủ */
export function toBookingReview(row: ReviewRow, own = true): BookingReview {
  const redacted = !own && row.hiddenAt !== null;
  return {
    id: row.id,
    type: row.type,
    overallRating: row.overallRating,
    categories: redacted ? null : categoryScores(row),
    comment: redacted ? '' : row.comment,
    hidden: row.hiddenAt !== null,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    response:
      row.response && row.respondedAt
        ? { body: row.response, respondedAt: row.respondedAt.toISOString() }
        : null,
  };
}

/** Trạng thái đánh giá của một chuyến đi nhìn từ `party`; bài của bên kia chỉ hiện khi đã công bố */
export function bookingReviewState(
  booking: { status: BookingStatus; reviewDeadlineAt: Date | null; reviews: ReviewRow[] },
  party: ReviewParty,
  now: Date,
): BookingReviewState {
  const ownType = reviewTypeOf(party);
  const mine = booking.reviews.find((review) => review.type === ownType) ?? null;
  const theirs = booking.reviews.find((review) => review.type !== ownType) ?? null;
  const status = reviewStatus(booking, mine, now);
  return {
    status,
    deadline: booking.reviewDeadlineAt?.toISOString() ?? null,
    editable: status === 'SUBMITTED' && booking.reviewDeadlineAt !== null && now < booking.reviewDeadlineAt,
    mine: mine ? toBookingReview(mine) : null,
    theirs: theirs?.publishedAt ? toBookingReview(theirs, false) : null,
    counterpartSubmitted: theirs !== null && theirs.publishedAt === null,
  };
}

type CategoryField = (typeof REVIEW_CATEGORY_FIELDS)[keyof typeof REVIEW_CATEGORY_FIELDS];

export type ReviewFields = { overallRating: number; comment: string } & Partial<
  Record<CategoryField, number>
>;

/** Các cột điểm và nhận xét ghi xuống từ form của mỗi bên */
export function reviewData(party: ReviewParty, input: GuestReviewInput | HostReviewInput): ReviewFields {
  if (party === 'host') {
    return { overallRating: input.overallRating, comment: input.comment };
  }
  const guest = input as GuestReviewInput;
  return {
    overallRating: guest.overallRating,
    cleanlinessRating: guest.cleanlinessRating,
    accuracyRating: guest.accuracyRating,
    communicationRating: guest.communicationRating,
    locationRating: guest.locationRating,
    checkInRating: guest.checkInRating,
    valueRating: guest.valueRating,
    comment: guest.comment,
  };
}

/** Thông báo đánh giá cho từng bên; mỗi bên thấy tên của bên kia */
export function reviewEvents(
  booking: NotifiableBooking,
  type: 'REVIEW_REMINDER' | 'REVIEW_PUBLISHED',
  audiences: readonly ReviewParty[],
  extra: Pick<ReviewNotificationData, 'deadline' | 'reason'> = {},
): NotificationEvent[] {
  return audiences.map((audience) => ({
    userId: audience === 'guest' ? booking.guestId : booking.hostId,
    type,
    data: {
      audience,
      bookingId: booking.id,
      code: booking.code,
      listingTitle: booking.listing.title ?? '',
      checkIn: toDay(booking.checkIn),
      checkOut: toDay(booking.checkOut),
      counterpartName: audience === 'guest' ? booking.host.firstName : booking.guest.firstName,
      ...extra,
    },
  }));
}
