import type { ReservationListItem } from './bookings.js';

/*
 * Số liệu làm host: tỷ lệ và thời gian phản hồi, trang Hôm nay (H6), Superhost (H8).
 */

/** Tỷ lệ/thời gian phản hồi hiển thị ở trang chỗ ở và hồ sơ tính trên chừng này ngày gần nhất */
export const RESPONSE_STATS_DAYS = 30;
/** Một lượt tin hỏi hoặc yêu cầu đặt được tính là đã phản hồi nếu host trả lời trong chừng này giờ */
export const RESPONSE_WINDOW_HOURS = 24;

export const RESPONSE_TIME_BUCKETS = ['WITHIN_HOUR', 'WITHIN_HOURS', 'WITHIN_DAY', 'DAYS'] as const;
export type ResponseTime = (typeof RESPONSE_TIME_BUCKETS)[number];

/** Mức thời gian phản hồi theo số phút trung vị: một giờ, vài giờ (≤ 12 giờ), một ngày, vài ngày */
export function responseTimeBucket(minutes: number): ResponseTime {
  if (minutes <= 60) {
    return 'WITHIN_HOUR';
  }
  if (minutes <= 12 * 60) {
    return 'WITHIN_HOURS';
  }
  if (minutes <= 24 * 60) {
    return 'WITHIN_DAY';
  }
  return 'DAYS';
}

export interface HostResponseStats {
  /** 0–1; null khi không có lượt nào cần trả lời */
  responseRate: number | null;
  responseTime: ResponseTime | null;
}

export const HOST_TODAY_TABS = ['checkingOut', 'hosting', 'arriving', 'upcoming', 'reviews'] as const;
export type HostTodayTab = (typeof HOST_TODAY_TABS)[number];

/** Khách mà host chưa đánh giá, còn trong hạn */
export interface PendingHostReview {
  reservationId: string;
  code: string;
  guest: { id: string; firstName: string; avatarUrl: string | null };
  listing: { id: string; title: string };
  checkIn: string;
  checkOut: string;
  deadline: string;
}

/** Trang Hôm nay của host: mỗi danh sách tối đa vài mục, kèm tổng số */
export interface HostToday {
  today: string;
  counts: Record<HostTodayTab, number>;
  /** Trả phòng hôm nay */
  checkingOut: ReservationListItem[];
  /** Đang ở (không gồm khách trả phòng hôm nay) */
  hosting: ReservationListItem[];
  /** Nhận phòng hôm nay hoặc ngày mai */
  arriving: ReservationListItem[];
  /** Nhận phòng trong 30 ngày tới (sau ngày mai) */
  upcoming: ReservationListItem[];
  reviews: PendingHostReview[];
  payouts: {
    /** Có tiền sắp nhận hoặc đang giữ nhưng chưa có phương thức nhận tiền */
    methodMissing: boolean;
    heldCount: number;
    heldAmount: number;
    currency: string;
  };
}

export interface SuperhostCriteria {
  minRatingAvg: number;
  minCompletedStays: number;
  /** Hoặc: ít nhất chừng này chuyến... */
  altMinStays: number;
  /** ...với tổng chừng này đêm */
  altMinNights: number;
  maxCancellationRate: number;
  minResponseRate: number;
}

export interface SuperhostStats {
  ratingAvg: number | null;
  reviewCount: number;
  completedStays: number;
  totalNights: number;
  /** 0–1 */
  cancellationRate: number;
  /** 0–1; null khi không có lượt nào cần trả lời (coi như đạt) */
  responseRate: number | null;
}

export interface SuperhostMeets {
  rating: boolean;
  stays: boolean;
  cancellation: boolean;
  response: boolean;
}

/** Đạt từng tiêu chí Superhost trên số liệu 12 tháng */
export function superhostMeets(stats: SuperhostStats, criteria: SuperhostCriteria): SuperhostMeets {
  return {
    rating: stats.ratingAvg !== null && stats.ratingAvg >= criteria.minRatingAvg,
    stays:
      stats.completedStays >= criteria.minCompletedStays ||
      (stats.completedStays >= criteria.altMinStays && stats.totalNights >= criteria.altMinNights),
    cancellation: stats.cancellationRate < criteria.maxCancellationRate,
    response: stats.responseRate === null || stats.responseRate >= criteria.minResponseRate,
  };
}

/** Ngày xét Superhost: đầu mỗi quý (giờ Việt Nam) */
const EVALUATION_MONTHS = [1, 4, 7, 10];

/** Ngày xét Superhost kế tiếp sau `today` ("YYYY-MM-DD") */
export function nextSuperhostEvaluation(today: string): string {
  const [year, month] = today.split('-').map(Number);
  const next = EVALUATION_MONTHS.find((candidate) => candidate > month);
  return next === undefined ? `${year + 1}-01-01` : `${year}-${String(next).padStart(2, '0')}-01`;
}

export interface SuperhostStatus {
  isSuperhost: boolean;
  since: string | null;
  /** Kỳ của số liệu hiện tại: 12 tháng tới hôm nay */
  periodStart: string;
  periodEnd: string;
  stats: SuperhostStats;
  criteria: SuperhostCriteria;
  meets: SuperhostMeets;
  nextEvaluationOn: string;
  lastEvaluation: { periodEnd: string; qualified: boolean } | null;
}
