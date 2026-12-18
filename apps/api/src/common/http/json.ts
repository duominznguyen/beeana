/**
 * JSON replacer cho response: tiền được lưu dạng BigInt (Prisma), JSON không có kiểu BigInt.
 * Chuyển sang number khi còn trong khoảng an toàn (±9 triệu tỷ, quá đủ cho VND).
 * Vượt khoảng thì báo lỗi thay vì âm thầm làm sai số.
 */
export function jsonReplacer(_key: string, value: unknown): unknown {
  if (typeof value !== 'bigint') {
    return value;
  }
  if (
    value > BigInt(Number.MAX_SAFE_INTEGER) ||
    value < BigInt(Number.MIN_SAFE_INTEGER)
  ) {
    throw new RangeError(
      `BigInt ${value} is outside the safe integer range and cannot be sent as a JSON number`,
    );
  }
  return Number(value);
}
