import type { Prisma } from '../generated/prisma/client.js';

/**
 * Đánh giá được hiện công khai và tính vào điểm: đã công bố và không bị admin ẩn (A7).
 * Mọi chỗ đọc đánh giá công khai (trang chỗ ở, hồ sơ, điểm listing, lịch sử khách, Superhost) dùng hằng này.
 */
export const PUBLIC_REVIEW_WHERE = {
  publishedAt: { not: null },
  hiddenAt: null,
} satisfies Prisma.ReviewWhereInput;
