import { z } from 'zod';

export const MAX_PAGE_SIZE = 100;
export const DEFAULT_PAGE_SIZE = 20;

/**
 * Query phân trang theo con trỏ (cursor), dùng cho mọi danh sách.
 * Cursor là chuỗi mờ do API trả về ở nextCursor; client chỉ việc gửi lại.
 */
export const paginationQuerySchema = z.object({
  cursor: z.string().min(1).optional(),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_PAGE_SIZE)
    .default(DEFAULT_PAGE_SIZE),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export interface Paginated<T> {
  items: T[];
  /** null khi đã hết dữ liệu */
  nextCursor: string | null;
}
