/*
 * Lưới lịch theo tháng. Mọi ngày là chuỗi "YYYY-MM-DD" và tính theo UTC, để không lệch múi giờ
 * giữa máy người dùng và giờ Việt Nam. Tuần bắt đầu từ thứ Hai.
 */

/** Tháng trong năm, `month` từ 0 (tháng 1) tới 11 */
export interface YearMonth {
  year: number;
  month: number;
}

export function isoDay(year: number, month: number, day: number): string {
  return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
}

export function daysInMonth({ year, month }: YearMonth): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

export function monthOf(day: string): YearMonth {
  const [year, month] = day.split("-").map(Number);
  return { year, month: month - 1 };
}

export function addMonths({ year, month }: YearMonth, delta: number): YearMonth {
  const date = new Date(Date.UTC(year, month + delta, 1));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() };
}

export function firstDayOf(ym: YearMonth): string {
  return isoDay(ym.year, ym.month, 1);
}

export function lastDayOf(ym: YearMonth): string {
  return isoDay(ym.year, ym.month, daysInMonth(ym));
}

/** Các ô của lưới tháng, bắt đầu từ thứ Hai; null là ô trống trước ngày 1 */
export function monthCells(ym: YearMonth): (string | null)[] {
  const firstWeekday = (new Date(Date.UTC(ym.year, ym.month, 1)).getUTCDay() + 6) % 7;
  return [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth(ym) }, (_, index) => isoDay(ym.year, ym.month, index + 1)),
  ];
}

/** Date lúc 00:00 UTC của một ngày, để định dạng với timeZone "UTC" */
export function dayToDate(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

/** Bảy ngày từ thứ Hai tới Chủ nhật, để in tên thứ ở đầu lưới (định dạng với timeZone "UTC") */
export function weekdayDates(): Date[] {
  // 1/1/2024 là thứ Hai
  return Array.from({ length: 7 }, (_, index) => new Date(Date.UTC(2024, 0, 1 + index)));
}
