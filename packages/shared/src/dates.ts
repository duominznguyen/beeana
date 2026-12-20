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

/** Độ lệch (ms) của giờ địa phương ở `timeZone` so với UTC tại thời điểm `date` */
function timeZoneOffset(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value);
  const local = Date.UTC(part('year'), part('month') - 1, part('day'), part('hour'), part('minute'), part('second'));
  return local - Math.floor(date.getTime() / 1000) * 1000;
}

/**
 * Thời điểm (Date) của giờ `time` ("HH:mm") ngày `day` theo giờ địa phương ở `timeZone`,
 * vd giờ nhận phòng 14:00 ngày 2027-01-04 ở Asia/Ho_Chi_Minh → 2027-01-04T07:00:00Z.
 */
export function zonedInstant(day: string, time: string, timeZone: string): Date {
  const wallClock = new Date(`${day}T${time}:00Z`);
  const offset = timeZoneOffset(wallClock, timeZone);
  const instant = new Date(wallClock.getTime() - offset);
  // Múi giờ có giờ mùa hè: độ lệch tại thời điểm thật có thể khác độ lệch tại lần đoán đầu
  const actualOffset = timeZoneOffset(instant, timeZone);
  return actualOffset === offset ? instant : new Date(wallClock.getTime() - actualOffset);
}
