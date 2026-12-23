import { z } from 'zod';
import { paginationQuerySchema, type Paginated } from './pagination.js';
import { ValidationMessage as M } from './validation.js';

/*
 * Đánh giá hai chiều (G8). Sau khi chuyến đi hoàn tất, khách đánh giá chỗ ở và host (điểm tổng,
 * 6 tiêu chí, nhận xét), host đánh giá khách (điểm tổng, nhận xét). Mỗi bên sửa được bài của mình
 * cho tới khi công bố. Hai bài được công bố cùng lúc khi cả hai đã viết, hoặc khi hết hạn viết
 * (bài nào có thì công bố bài đó). Host trả lời công khai được một lần dưới bài của khách.
 */

export const REVIEW_CATEGORIES = [
  'cleanliness',
  'accuracy',
  'communication',
  'location',
  'checkIn',
  'value',
] as const;
export type ReviewCategory = (typeof REVIEW_CATEGORIES)[number];

/** Tên trường điểm của từng tiêu chí trong form và API */
export const REVIEW_CATEGORY_FIELDS = {
  cleanliness: 'cleanlinessRating',
  accuracy: 'accuracyRating',
  communication: 'communicationRating',
  location: 'locationRating',
  checkIn: 'checkInRating',
  value: 'valueRating',
} as const satisfies Record<ReviewCategory, string>;

export const REVIEW_MAX_RATING = 5;
export const REVIEW_COMMENT_MAX_LENGTH = 1000;
export const REVIEW_RESPONSE_MAX_LENGTH = 1000;

/** Số sao 1–5; form gửi chuỗi nên ép kiểu, ô bỏ trống thành lỗi "chưa chấm điểm" */
const rating = z.coerce
  .number({ error: M.ratingRequired })
  .int({ error: M.ratingRequired })
  .min(1, { error: M.ratingRequired })
  .max(REVIEW_MAX_RATING, { error: M.ratingRequired });

function text(max: number) {
  return z
    .string({ error: M.required })
    .trim()
    .normalize('NFC')
    .min(1, { error: M.required })
    .max(max, { error: M.tooLong });
}

export const guestReviewSchema = z.object({
  overallRating: rating,
  cleanlinessRating: rating,
  accuracyRating: rating,
  communicationRating: rating,
  locationRating: rating,
  checkInRating: rating,
  valueRating: rating,
  comment: text(REVIEW_COMMENT_MAX_LENGTH),
});
export type GuestReviewInput = z.infer<typeof guestReviewSchema>;

export const hostReviewSchema = z.object({
  overallRating: rating,
  comment: text(REVIEW_COMMENT_MAX_LENGTH),
});
export type HostReviewInput = z.infer<typeof hostReviewSchema>;

export const reviewResponseSchema = z.object({ response: text(REVIEW_RESPONSE_MAX_LENGTH) });
export type ReviewResponseInput = z.infer<typeof reviewResponseSchema>;

export const listingReviewsQuerySchema = paginationQuerySchema;
export type ListingReviewsQuery = z.infer<typeof listingReviewsQuerySchema>;

/** Đánh giá về một người: khi người đó là host (khách viết) hay khi là khách (host viết) */
export const REVIEW_ABOUT = ['host', 'guest'] as const;
export type ReviewAbout = (typeof REVIEW_ABOUT)[number];

export const userReviewsQuerySchema = paginationQuerySchema.extend({
  about: z.enum(REVIEW_ABOUT).default('host'),
});
export type UserReviewsQuery = z.infer<typeof userReviewsQuerySchema>;

export type ReviewType = 'GUEST_TO_HOST' | 'HOST_TO_GUEST';
export type ReviewCategoryScores = Record<ReviewCategory, number>;

export interface ReviewResponse {
  body: string;
  respondedAt: string;
}

/** Đánh giá đã công bố, hiện ở trang chỗ ở và trang hồ sơ */
export interface PublicReview {
  id: string;
  type: ReviewType;
  author: { id: string; firstName: string; avatarUrl: string | null };
  overallRating: number;
  comment: string;
  publishedAt: string;
  /** Tháng nhận phòng, "YYYY-MM" */
  stayMonth: string;
  listing: { id: string; title: string };
  /** Lời trả lời công khai của host (chỉ có ở bài khách viết) */
  response: ReviewResponse | null;
}

export interface ReviewSummary {
  ratingAvg: number | null;
  reviewCount: number;
  /** Điểm trung bình từng tiêu chí; null khi chưa có bài nào */
  categories: ReviewCategoryScores | null;
}

export interface ListingReviews extends ReviewSummary, Paginated<PublicReview> {}

/** Một bài đánh giá trong một chuyến đi, nhìn từ người trong cuộc (đầy đủ điểm từng tiêu chí) */
export interface BookingReview {
  id: string;
  type: ReviewType;
  overallRating: number;
  /** null ở bài host viết về khách */
  categories: ReviewCategoryScores | null;
  comment: string;
  /** null khi chưa công bố */
  publishedAt: string | null;
  response: ReviewResponse | null;
  /** Admin ẩn bài này sau khi có báo cáo vi phạm (A7). Bài của bên kia bị ẩn thì không có nhận xét. */
  hidden: boolean;
}

/**
 * Trạng thái đánh giá của một chuyến đi theo người xem:
 * NOT_YET (chuyến chưa hoàn tất), OPEN (đang mở, mình chưa viết), SUBMITTED (đã viết, chưa công bố),
 * PUBLISHED (bài của mình đã công bố), CLOSED (hết hạn mà mình chưa viết).
 */
export const REVIEW_STATUSES = ['NOT_YET', 'OPEN', 'SUBMITTED', 'PUBLISHED', 'CLOSED'] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export interface BookingReviewState {
  status: ReviewStatus;
  /** Hạn viết và sửa; null khi chuyến chưa hoàn tất */
  deadline: string | null;
  /** Còn sửa được bài của mình (đã viết, chưa công bố, chưa hết hạn) */
  editable: boolean;
  mine: BookingReview | null;
  /** Bài của bên kia, chỉ có khi đã công bố */
  theirs: BookingReview | null;
  /** Bên kia đã viết nhưng chưa công bố: mời mình viết để cả hai cùng hiện */
  counterpartSubmitted: boolean;
}

/** Trang viết đánh giá (chưa có tiền tố ngôn ngữ) của khách hoặc của host */
export function reviewPath(audience: 'guest' | 'host', bookingId: string): string {
  return audience === 'host' ? `/host/reservations/${bookingId}/review` : `/trips/${bookingId}/review`;
}
