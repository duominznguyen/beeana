import type { AdminDashboard, FeeRevenueMonth } from '@beeana/shared';

/** Tổng phí host của các booking đã xác nhận có cùng ngày nhận phòng */
export interface FeeByCheckInDay {
  /** "YYYY-MM-DD" (ngày theo giờ Việt Nam, đúng như cột Booking.checkIn) */
  checkIn: string;
  hostFee: number;
}

export interface FeeRevenueInput {
  year: number;
  /** Năm hiện tại theo giờ Việt Nam (luôn có trong danh sách năm) */
  currentYear: number;
  /** Hôm nay theo giờ Việt Nam: ngày nhận phòng tới hôm nay là "đã thu", sau hôm nay là "dự kiến" */
  today: string;
  /** Các năm có booking đã xác nhận */
  yearsWithData: number[];
  /** Chỉ các ngày thuộc `year` */
  days: FeeByCheckInDay[];
}

/** Doanh thu phí theo tháng nhận phòng của một năm (A1). Hàm thuần: hôm nay truyền vào. */
export function feeRevenueReport(input: FeeRevenueInput): AdminDashboard['revenue'] {
  const months: FeeRevenueMonth[] = Array.from({ length: 12 }, (_, index) => ({
    month: index + 1,
    collected: 0,
    expected: 0,
  }));
  for (const day of input.days) {
    const [year, month] = day.checkIn.split('-').map(Number);
    if (year !== input.year) {
      continue;
    }
    if (day.checkIn <= input.today) {
      months[month - 1].collected += day.hostFee;
    } else {
      months[month - 1].expected += day.hostFee;
    }
  }
  return {
    year: input.year,
    years: [...new Set([input.currentYear, ...input.yearsWithData])].sort((a, b) => b - a),
    currency: 'VND',
    totals: {
      collected: months.reduce((sum, month) => sum + month.collected, 0),
      expected: months.reduce((sum, month) => sum + month.expected, 0),
    },
    months,
  };
}
