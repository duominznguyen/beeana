/*
 * Ngày dạng "YYYY-MM-DD" (không có giờ, không múi giờ): ngày nhận/trả phòng, ngày trên lịch.
 * Khi cần đổi sang Date thì dùng 00:00 UTC, đúng cách Prisma đọc/ghi cột @db.Date.
 */

const DAY_MS = 86_400_000;

/** "YYYY-MM-DD" → Date lúc 00:00 UTC */
export function toDate(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

/** Date (00:00 UTC) → "YYYY-MM-DD" */
export function toDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Cộng (hoặc trừ, nếu âm) một số ngày */
export function addDays(day: string, amount: number): string {
  return toDay(new Date(toDate(day).getTime() + amount * DAY_MS));
}

/** Số ngày giữa hai ngày (to - from) */
export function daysBetween(from: string, to: string): number {
  return Math.round((toDate(to).getTime() - toDate(from).getTime()) / DAY_MS);
}

/** Các đêm của một kỳ ở: từ ngày nhận phòng tới trước ngày trả phòng */
export function eachNight(checkIn: string, checkOut: string): string[] {
  const nights: string[] = [];
  for (let day = checkIn; day < checkOut; day = addDays(day, 1)) {
    nights.push(day);
  }
  return nights;
}
