import { ErrorCode } from '@beeana/shared';
import { AppException } from '../common/errors/app.exception.js';

/*
 * Phân trang theo số dòng đã bỏ qua: các danh sách booking sắp theo ngày nhận phòng hoặc hạn trả lời,
 * không theo id, nên cursor là offset (như danh sách listing của admin).
 */

export function offsetCursor(cursor: string | undefined): number {
  if (!cursor) {
    return 0;
  }
  if (!/^\d{1,9}$/.test(cursor)) {
    throw new AppException(ErrorCode.BAD_REQUEST, 'Invalid cursor');
  }
  return Number(cursor);
}

/** `fetched` là số dòng đã lấy với take = limit + 1 */
export function nextOffsetCursor(offset: number, limit: number, fetched: number): string | null {
  return fetched > limit ? String(offset + limit) : null;
}
