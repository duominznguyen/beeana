import type { useFormatter } from "next-intl";
import { dayToDate } from "@/lib/calendar/month";

type Formatter = Pick<ReturnType<typeof useFormatter>, "dateTimeRange">;

/**
 * Khoảng ngày của kỳ ở, vd "5 – 7 thg 3, 2027".
 * ICU của Node đặt khoảng trắng hẹp (U+2009) quanh dấu gạch, Chrome dùng khoảng trắng thường:
 * client component render trên server sẽ lệch khi hydrate nếu không chuẩn hóa.
 */
export function formatStayRange(format: Formatter, checkIn: string, checkOut: string): string {
  return format
    .dateTimeRange(dayToDate(checkIn), dayToDate(checkOut), {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    })
    .replace(/[\u2009\u202f]/g, " ");
}
