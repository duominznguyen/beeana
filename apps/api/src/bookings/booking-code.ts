import { randomBytes } from 'node:crypto';

/** Base32 Crockford: bỏ I, L, O, U để đọc qua điện thoại không nhầm */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const PREFIX = 'BNA';
const LENGTH = 7;

/** Mã đặt phòng hiển thị cho người dùng, vd "BNA7K2Q9XM" (32^7 ≈ 34 tỷ mã) */
export function generateBookingCode(random: (size: number) => Uint8Array = randomBytes): string {
  // 256 chia hết cho 32 nên lấy phần dư không làm lệch phân phối
  return PREFIX + Array.from(random(LENGTH), (byte) => ALPHABET[byte % ALPHABET.length]).join('');
}

export const BOOKING_CODE_PATTERN = /^BNA[0-9A-HJKMNP-TV-Z]{7}$/;
