import { z } from 'zod';
import type { GeoPosition } from './geocoding.js';
import type { IdentityVerificationStatus } from './identity.js';
import {
  LISTING_MAX_GUESTS,
  dateField,
  type CancellationPolicy,
  type PropertyType,
  type RoomType,
} from './listings.js';
import { paginationQuerySchema } from './pagination.js';
import type { BookingReviewState } from './reviews.js';
import type { CancellationRule } from './settings.js';
import { countField, refineStay, type NightlyRate, type StayDiscount, type StayQuote } from './search.js';
import type { AdminAuditEntry, PublicProfile } from './users.js';
import { ValidationMessage as M } from './validation.js';

/*
 * Đặt phòng và thanh toán giả lập (G4, G5, H4, A5).
 *
 * Vòng đời: khách bấm nút cuối → AWAITING_PAYMENT (giữ lịch trong lúc ở cổng thanh toán) →
 *   Instant Book: thu tiền → CONFIRMED → COMPLETED sau giờ trả phòng
 *   Request to Book: giữ tiền → PENDING_HOST_APPROVAL → CONFIRMED | DECLINED | EXPIRED
 * Hủy sau khi xác nhận: CANCELLED_BY_GUEST (hoàn theo chính sách) hoặc CANCELLED_BY_HOST (hoàn 100%).
 */

export const BOOKING_STATUSES = [
  'AWAITING_PAYMENT',
  'PENDING_HOST_APPROVAL',
  'CONFIRMED',
  'COMPLETED',
  'DECLINED',
  'EXPIRED',
  'CANCELLED_BY_GUEST',
  'CANCELLED_BY_HOST',
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const PAYMENT_STATUSES = ['PENDING', 'AUTHORIZED', 'CAPTURED', 'VOIDED', 'FAILED'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const REFUND_STATUSES = ['PENDING', 'SUCCEEDED', 'FAILED'] as const;
export type RefundStatus = (typeof REFUND_STATUSES)[number];

/** INSTANT: thanh toán xong là xác nhận; REQUEST: giữ tiền và chờ host trả lời */
export const BOOKING_MODES = ['INSTANT', 'REQUEST'] as const;
export type BookingMode = (typeof BOOKING_MODES)[number];

export const BOOKING_MESSAGE_MAX_LENGTH = 1000;
export const BOOKING_REASON_MAX_LENGTH = 500;
/** Số booking chờ thanh toán tối đa của một khách cùng lúc (chặn giữ lịch hàng loạt) */
export const BOOKING_MAX_UNPAID_PER_GUEST = 3;

/** Chuỗi tùy chọn: bỏ trống hoặc chuỗi rỗng thành null */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: M.tooLong })
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional()
    .transform((value) => value ?? null);

// Đặt phòng (khách)

/** Trang đặt phòng: báo giá kèm điều kiện đặt của khách đang đăng nhập */
export const bookingPreviewQuerySchema = refineStay(
  z.object({
    listingId: z.uuid(),
    checkIn: dateField,
    checkOut: dateField,
    guests: countField(1, LISTING_MAX_GUESTS).default(1),
  }),
);
export type BookingPreviewQuery = z.infer<typeof bookingPreviewQuerySchema>;

export const createBookingSchema = refineStay(
  z.object({
    listingId: z.uuid(),
    checkIn: dateField,
    checkOut: dateField,
    guests: z.number({ error: M.required }).int().min(1, { error: M.outOfRange }).max(LISTING_MAX_GUESTS, {
      error: M.outOfRange,
    }),
    /** Lời nhắn cho host: bắt buộc khi phải gửi yêu cầu đặt */
    message: optionalText(BOOKING_MESSAGE_MAX_LENGTH),
    /** Tổng tiền khách đã thấy; giá đổi thì API từ chối để khách xem lại */
    expectedTotal: z.number().int().min(0),
  }),
);
export type CreateBookingInput = z.input<typeof createBookingSchema>;

export const cancelBookingSchema = z.object({ reason: optionalText(BOOKING_REASON_MAX_LENGTH) });
export type CancelBookingInput = z.input<typeof cancelBookingSchema>;

export const declineBookingSchema = z.object({ reason: optionalText(BOOKING_REASON_MAX_LENGTH) });
export type DeclineBookingInput = z.input<typeof declineBookingSchema>;

/** Kết quả khách chọn trên cổng thanh toán giả lập */
export const MOCK_PAYMENT_OUTCOMES = ['SUCCESS', 'FAILURE'] as const;
export const mockPaymentOutcomeSchema = z.object({ outcome: z.enum(MOCK_PAYMENT_OUTCOMES) });
export type MockPaymentOutcomeInput = z.infer<typeof mockPaymentOutcomeSchema>;

export const TRIP_TABS = ['upcoming', 'past', 'cancelled'] as const;
export type TripTab = (typeof TRIP_TABS)[number];
export const tripsQuerySchema = paginationQuerySchema.extend({ tab: z.enum(TRIP_TABS).default('upcoming') });
export type TripsQuery = z.infer<typeof tripsQuerySchema>;

export const HOST_RESERVATION_TABS = ['pending', 'upcoming', 'current', 'past', 'cancelled'] as const;
export type HostReservationTab = (typeof HOST_RESERVATION_TABS)[number];
export const hostReservationsQuerySchema = paginationQuerySchema.extend({
  tab: z.enum(HOST_RESERVATION_TABS).default('pending'),
  listingId: z.uuid().optional(),
});
export type HostReservationsQuery = z.infer<typeof hostReservationsQuerySchema>;

export const adminBookingsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(BOOKING_STATUSES).optional(),
  /** Mã booking, email khách/host hoặc tên listing */
  q: z.string().trim().max(100).optional(),
});
export type AdminBookingsQuery = z.infer<typeof adminBookingsQuerySchema>;

// Dữ liệu trả về

/** Thông tin listing đi kèm một booking (ảnh bìa, vị trí khu vực) */
export interface BookingListingSummary {
  id: string;
  title: string;
  propertyType: PropertyType;
  roomType: RoomType;
  ward: string | null;
  province: string;
  coverPhotoUrl: string | null;
  ratingAvg: number | null;
  reviewCount: number;
}

/**
 * Một khoảng thời gian hủy và số tiền được hoàn nếu hủy trong khoảng đó.
 * Các khoảng nối tiếp nhau từ bây giờ tới giờ nhận phòng; sau giờ nhận phòng không hủy được.
 */
export interface RefundPeriod {
  /** Hủy trước thời điểm này (ISO) */
  until: string;
  refundPercent: number;
  /** Flexible sát ngày: hoàn tất cả trừ đêm đầu */
  excludesFirstNight: boolean;
  refundAmount: number;
}

export interface BookingHouseRules {
  checkInStartTime: string | null;
  checkInEndTime: string | null;
  checkOutTime: string | null;
  petsAllowed: boolean;
  smokingAllowed: boolean;
  eventsAllowed: boolean;
  additionalRules: string | null;
}

/** Trang đặt phòng (G4) */
export interface BookingPreview {
  listing: BookingListingSummary &
    BookingHouseRules & {
      maxGuests: number;
      cancellationPolicy: CancellationPolicy;
      /** Quy tắc hiện hành của chính sách, sẽ được chốt vào booking */
      cancellationRule: CancellationRule;
    };
  host: PublicProfile;
  quote: StayQuote;
  guests: number;
  mode: BookingMode;
  /** Listing bật Instant Book chỉ cho khách có lịch sử tốt, khách chưa đạt nên phải gửi yêu cầu */
  instantBookNeedsTrackRecord: boolean;
  /** Điều kiện ở bước cuối: email và danh tính của khách */
  guest: {
    emailVerified: boolean;
    identityVerified: boolean;
    /** Trạng thái hồ sơ mới nhất (NONE: chưa gửi) */
    identityStatus: IdentityVerificationStatus | 'NONE';
    identityRejectionReason: string | null;
  };
  /** Giờ nhận/trả phòng theo giờ địa phương của listing (ISO) */
  checkInAt: string;
  checkOutAt: string;
  /** Mốc hoàn tiền nếu đặt bây giờ */
  refundSchedule: RefundPeriod[];
  paymentWindowMinutes: number;
  requestResponseHours: number;
}

export interface CreatedBooking {
  bookingId: string;
  code: string;
  paymentId: string;
  /** Hạn giữ lịch để thanh toán */
  expiresAt: string;
}

/** Phiên thanh toán trên cổng giả lập */
export interface MockPaymentSession {
  id: string;
  status: PaymentStatus;
  amount: number;
  currency: string;
  failureReason: string | null;
  /** CAPTURE: thu tiền ngay (Instant Book); AUTHORIZE: chỉ giữ tiền tới khi host trả lời */
  intent: 'CAPTURE' | 'AUTHORIZE';
  booking: {
    id: string;
    code: string;
    status: BookingStatus;
    listingId: string;
    listingTitle: string;
    checkIn: string;
    checkOut: string;
    guestCount: number;
    /** Hạn giữ lịch khi còn chờ thanh toán */
    expiresAt: string | null;
  };
}

export interface BookingPrice {
  currency: string;
  nights: number;
  nightlyRates: NightlyRate[];
  subtotal: number;
  discount: StayDiscount | null;
  total: number;
  /** Tổng đã hoàn cho khách */
  refundAmount: number;
}

/** Tiền của booking nhìn từ phía khách */
export interface BookingMoney {
  /** Đã thu */
  paid: number;
  /** Đang giữ (Request to Book chờ host) */
  held: number;
  refunded: number;
}

export interface TripListItem {
  id: string;
  code: string;
  status: BookingStatus;
  checkIn: string;
  checkOut: string;
  nights: number;
  guestCount: number;
  currency: string;
  totalPrice: number;
  listing: BookingListingSummary;
  host: { id: string; firstName: string; avatarUrl: string | null };
  /** Hạn host trả lời (PENDING_HOST_APPROVAL) */
  expiresAt: string | null;
  submittedAt: string;
  /** Chuyến đã hoàn tất, còn hạn và khách chưa đánh giá */
  reviewDue: boolean;
}

/** Địa chỉ chính xác: chỉ khách có booking đã xác nhận mới thấy */
export interface TripAddress {
  formattedAddress: string;
  addressLine: string;
  ward: string | null;
  district: string | null;
  province: string;
  position: GeoPosition;
  checkInInstructions: string | null;
}

export interface TripDetail {
  id: string;
  code: string;
  status: BookingStatus;
  instantBook: boolean;
  checkIn: string;
  checkOut: string;
  checkInAt: string;
  checkOutAt: string;
  guestCount: number;
  guestMessage: string | null;
  /** Hội thoại giữa khách và host về listing này (null với booking tạo trước khi có nhắn tin) */
  conversationId: string | null;
  price: BookingPrice;
  money: BookingMoney;
  cancellationPolicy: CancellationPolicy;
  /** Quy tắc hủy chốt lúc đặt */
  cancellationRule: CancellationRule;
  expiresAt: string | null;
  submittedAt: string | null;
  confirmedAt: string | null;
  declinedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  completedAt: string | null;
  listing: BookingListingSummary & BookingHouseRules;
  host: PublicProfile;
  /** null khi booking chưa xác nhận hoặc đã hủy */
  address: TripAddress | null;
  /** Hủy được: chờ host (rút yêu cầu) hoặc đã xác nhận và chưa tới giờ nhận phòng */
  canCancel: boolean;
  /** Còn chờ thanh toán và chưa hết hạn: lần thanh toán để quay lại cổng */
  pendingPaymentId: string | null;
  review: BookingReviewState;
}

/** Xem trước trước khi hủy: CANCEL (đã xác nhận, hoàn theo chính sách) hoặc WITHDRAW (rút yêu cầu, nhả tiền giữ) */
export interface CancellationPreview {
  kind: 'CANCEL' | 'WITHDRAW';
  policy: CancellationPolicy;
  currency: string;
  total: number;
  refundAmount: number;
  refundPercent: number;
  excludesFirstNight: boolean;
  /** Các mốc còn lại, khoảng đầu tiên là mức áp dụng nếu hủy bây giờ */
  schedule: RefundPeriod[];
}

export interface ReservationListItem {
  id: string;
  code: string;
  status: BookingStatus;
  instantBook: boolean;
  checkIn: string;
  checkOut: string;
  nights: number;
  guestCount: number;
  currency: string;
  totalPrice: number;
  hostPayout: number;
  listing: { id: string; title: string; coverPhotoUrl: string | null };
  guest: { id: string; firstName: string; avatarUrl: string | null; identityVerified: boolean };
  /** Hạn trả lời yêu cầu (PENDING_HOST_APPROVAL) */
  expiresAt: string | null;
  submittedAt: string;
}

export interface ReservationDetail {
  id: string;
  code: string;
  status: BookingStatus;
  instantBook: boolean;
  checkIn: string;
  checkOut: string;
  checkInAt: string;
  checkOutAt: string;
  guestCount: number;
  guestMessage: string | null;
  /** Hội thoại giữa khách và host về listing này (null với booking tạo trước khi có nhắn tin) */
  conversationId: string | null;
  price: BookingPrice;
  /** % phí host chốt lúc đặt (basis points, 1500 = 15%) */
  hostFeeBps: number;
  hostFeeAmount: number;
  hostPayout: number;
  cancellationPolicy: CancellationPolicy;
  expiresAt: string | null;
  submittedAt: string | null;
  confirmedAt: string | null;
  declinedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  completedAt: string | null;
  listing: { id: string; title: string; coverPhotoUrl: string | null };
  guest: PublicProfile & { completedTrips: number };
  /** Yêu cầu còn hạn trả lời */
  canRespond: boolean;
  /** Đã xác nhận và chưa tới giờ nhận phòng */
  canCancel: boolean;
  review: BookingReviewState;
}

// Admin (A5)

export interface BookingPartyDto {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}

export interface AdminBookingListItem {
  id: string;
  code: string;
  status: BookingStatus;
  instantBook: boolean;
  checkIn: string;
  checkOut: string;
  nights: number;
  guestCount: number;
  currency: string;
  totalPrice: number;
  listing: { id: string; title: string };
  guest: BookingPartyDto;
  host: BookingPartyDto;
  createdAt: string;
  submittedAt: string | null;
}

export interface RefundDto {
  id: string;
  amount: number;
  currency: string;
  status: RefundStatus;
  reason: string | null;
  providerRef: string | null;
  processedAt: string | null;
  createdAt: string;
}

export interface PaymentDto {
  id: string;
  provider: string;
  providerRef: string | null;
  amount: number;
  currency: string;
  status: PaymentStatus;
  failureReason: string | null;
  createdAt: string;
  authorizedAt: string | null;
  capturedAt: string | null;
  voidedAt: string | null;
  failedAt: string | null;
  refunds: RefundDto[];
}

export interface AdminBookingDetail extends AdminBookingListItem {
  price: BookingPrice;
  hostFeeBps: number;
  hostFeeAmount: number;
  hostPayout: number;
  cancellationPolicy: CancellationPolicy;
  /** Quy tắc hủy chốt lúc đặt */
  cancellationRule: CancellationRule;
  guestMessage: string | null;
  expiresAt: string | null;
  confirmedAt: string | null;
  declinedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  completedAt: string | null;
  payments: PaymentDto[];
  /** Payout giả lập (GĐ 6) */
  payout: { id: string; amount: number; status: string; scheduledAt: string; paidAt: string | null } | null;
  history: AdminAuditEntry[];
}

/** Trang chi tiết booking (chưa có tiền tố ngôn ngữ): Chuyến đi của khách hoặc trang đặt phòng của host */
export function bookingPath(audience: 'guest' | 'host', bookingId: string): string {
  return audience === 'host' ? `/host/reservations/${bookingId}` : `/trips/${bookingId}`;
}
