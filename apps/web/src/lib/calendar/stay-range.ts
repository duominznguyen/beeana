import { daysBetween, eachNight } from "@beeana/shared";

/** Ngày nhận/trả phòng đang chọn trên lịch */
export interface StayDates {
  checkIn: string | null;
  checkOut: string | null;
}

export interface StayRules {
  /** Hôm nay (giờ Việt Nam): không chọn được ngày trước đó */
  today: string;
  /** Đêm đó còn trống không; không có thì coi mọi đêm đều trống (lịch của thanh tìm kiếm) */
  isAvailable?: (night: string) => boolean;
  minNights?: number;
  maxNights?: number;
}

/** Chọn được làm ngày nhận phòng: không ở quá khứ và đêm đó còn trống */
export function canCheckIn(date: string, rules: StayRules): boolean {
  return date >= rules.today && (rules.isAvailable?.(date) ?? true);
}

/**
 * Trả phòng ngày `date` được không khi nhận phòng `checkIn`: số đêm trong khoảng tối thiểu/tối đa,
 * mọi đêm ở giữa còn trống. Bản thân ngày trả phòng không phải một đêm, nên được rơi vào ngày đã kín.
 */
export function canCheckOut(checkIn: string, date: string, rules: StayRules): boolean {
  const nights = daysBetween(checkIn, date);
  if (nights < Math.max(1, rules.minNights ?? 1) || nights > (rules.maxNights ?? Infinity)) {
    return false;
  }
  return !rules.isAvailable || eachNight(checkIn, date).every(rules.isAvailable);
}

/**
 * Bấm vào một ngày: đang có ngày nhận phòng mà chưa có ngày trả phòng thì ngày hợp lệ sau đó thành
 * ngày trả phòng; còn lại thì bắt đầu chọn lại từ ngày nhận phòng. Ngày không chọn được thì giữ nguyên.
 */
export function pickDate(current: StayDates, date: string, rules: StayRules): StayDates {
  if (current.checkIn && !current.checkOut && date > current.checkIn && canCheckOut(current.checkIn, date, rules)) {
    return { checkIn: current.checkIn, checkOut: date };
  }
  if (canCheckIn(date, rules)) {
    return { checkIn: date, checkOut: null };
  }
  return current;
}

/** Ngày có nằm trong khoảng đang chọn không (tính cả hai đầu) */
export function inRange(date: string, dates: StayDates): boolean {
  return dates.checkIn !== null && dates.checkOut !== null && date >= dates.checkIn && date <= dates.checkOut;
}
