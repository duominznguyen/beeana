import { z } from 'zod';
import { daysBetween } from './dates.js';
import { imageUploadRequestSchema } from './images.js';
import { paginationQuerySchema } from './pagination.js';
import { ValidationMessage as M } from './validation.js';

/*
 * Listing (H1, H2, H3, A3): hằng số, schema của từng bước wizard và kiểu dữ liệu trả về.
 * Mỗi bước có một schema riêng; API lưu nháp từng bước, và chỉ kiểm tra đủ mọi bước khi host gửi duyệt.
 */

export const PROPERTY_TYPES = [
  'HOUSE',
  'APARTMENT',
  'VILLA',
  'TOWNHOUSE',
  'HOMESTAY',
  'GUESTHOUSE',
  'BUNGALOW',
  'CABIN',
  'TINY_HOME',
  'FARM_STAY',
  'OTHER',
] as const;
export type PropertyType = (typeof PROPERTY_TYPES)[number];

export const ROOM_TYPES = ['ENTIRE_PLACE', 'PRIVATE_ROOM', 'SHARED_ROOM'] as const;
export type RoomType = (typeof ROOM_TYPES)[number];

/** Loại không gian trong listing ("nơi bạn sẽ ngủ") */
export const SPACE_TYPES = ['BEDROOM', 'LIVING_ROOM', 'OTHER'] as const;
export type SpaceType = (typeof SPACE_TYPES)[number];

export const BED_TYPES = [
  'SINGLE',
  'DOUBLE',
  'QUEEN',
  'KING',
  'SOFA_BED',
  'BUNK_BED',
  'FLOOR_MATTRESS',
] as const;
export type BedType = (typeof BED_TYPES)[number];

export const CANCELLATION_POLICIES = ['FLEXIBLE', 'MODERATE', 'FIRM', 'STRICT'] as const;
export type CancellationPolicy = (typeof CANCELLATION_POLICIES)[number];

/**
 * DRAFT → PENDING_REVIEW → APPROVED (đã duyệt, chờ host xác minh danh tính) → PUBLISHED
 *                        ↘ REJECTED
 * Host tạm ẩn: UNLISTED. Admin ẩn: SUSPENDED.
 */
export const LISTING_STATUSES = [
  'DRAFT',
  'PENDING_REVIEW',
  'APPROVED',
  'PUBLISHED',
  'REJECTED',
  'UNLISTED',
  'SUSPENDED',
] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

/** Host sửa được listing ở các trạng thái này. Đang chờ duyệt hoặc bị admin ẩn thì khóa. */
export const EDITABLE_LISTING_STATUSES: readonly ListingStatus[] = [
  'DRAFT',
  'REJECTED',
  'APPROVED',
  'PUBLISHED',
  'UNLISTED',
];

/** Các bước của wizard (H1), theo thứ tự. Bước thứ n (đếm từ 1) ứng với lastCompletedStep = n. */
export const LISTING_STEPS = [
  'type',
  'location',
  'capacity',
  'amenities',
  'photos',
  'description',
  'pricing',
  'booking',
  'rules',
  'review',
] as const;
export type ListingStep = (typeof LISTING_STEPS)[number];

/** Số thứ tự (từ 1) của một bước */
export function listingStepNumber(step: ListingStep): number {
  return LISTING_STEPS.indexOf(step) + 1;
}

// Giới hạn

export const LISTING_TITLE_MAX_LENGTH = 50;
export const LISTING_DESCRIPTION_MAX_LENGTH = 2000;
export const LISTING_RULES_MAX_LENGTH = 1000;
export const LISTING_CHECK_IN_INSTRUCTIONS_MAX_LENGTH = 2000;
export const LISTING_MAX_GUESTS = 16;
export const LISTING_MAX_ROOMS = 30;
export const LISTING_MAX_BATHROOMS = 50;
export const LISTING_MAX_BEDS_PER_TYPE = 20;
/** Giá mỗi đêm (VND) */
export const LISTING_PRICE_MIN = 50_000;
export const LISTING_PRICE_MAX = 100_000_000;
export const LISTING_DISCOUNT_MAX_PERCENT = 99;
export const LISTING_MAX_NIGHTS = 365;
export const LISTING_PHOTOS_MIN = 5;
export const LISTING_PHOTOS_MAX = 50;
export const LISTING_PHOTO_MAX_BYTES = 10 * 1024 * 1024;
export const LISTING_AMENITIES_MAX = 100;

// Trường dùng chung

const requiredText = (max: number) =>
  z.string().trim().min(1, { error: M.required }).max(max, { error: M.tooLong });

/** Chuỗi tùy chọn: chuỗi rỗng thành null */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: M.tooLong })
    .transform((value) => (value === '' ? null : value))
    .nullable();

const intBetween = (min: number, max: number, error: string = M.outOfRange) =>
  z.number({ error: M.required }).int({ error }).min(min, { error }).max(max, { error });

const priceField = intBetween(LISTING_PRICE_MIN, LISTING_PRICE_MAX, M.priceOutOfRange);

const discountField = intBetween(1, LISTING_DISCOUNT_MAX_PERCENT, M.discountOutOfRange).nullable();

/** Giờ dạng "HH:mm", vd "14:00" */
export const timeOfDayField = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: M.timeInvalid });

/** Ngày dạng "YYYY-MM-DD" */
export const dateField = z.iso.date({ error: M.dateInvalid });

// Bước 1: loại chỗ ở

export const listingTypeSchema = z.object({
  propertyType: z.enum(PROPERTY_TYPES, { error: M.required }),
  roomType: z.enum(ROOM_TYPES, { error: M.required }),
});
export type ListingTypeInput = z.infer<typeof listingTypeSchema>;

// Bước 2: vị trí (gợi ý địa chỉ và bản đồ OpenStreetMap, hoặc nhập tay)

export const listingLocationSchema = z.object({
  /** Đối tượng OpenStreetMap của địa chỉ đã chọn từ gợi ý, vd "N4887456421" (node), "W37770763" (way) */
  osmPlaceId: optionalText(50).optional().default(null),
  formattedAddress: requiredText(300),
  /** Số nhà, tên đường */
  addressLine: requiredText(200),
  ward: optionalText(100),
  /** Từ 7/2025 Việt Nam bỏ cấp huyện, nên có thể trống */
  district: optionalText(100),
  province: requiredText(100),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, { error: M.required }),
  postalCode: optionalText(20).optional().default(null),
  latitude: z.number({ error: M.required }).min(-90).max(90),
  longitude: z.number({ error: M.required }).min(-180).max(180),
});
export type ListingLocationInput = z.input<typeof listingLocationSchema>;

// Bước 3: sức chứa và chỗ ngủ

export const listingBedSchema = z.object({
  type: z.enum(BED_TYPES),
  quantity: intBetween(1, LISTING_MAX_BEDS_PER_TYPE),
});

export const listingRoomSchema = z.object({
  type: z.enum(SPACE_TYPES),
  name: optionalText(50).optional().default(null),
  beds: z.array(listingBedSchema).max(BED_TYPES.length),
});
export type ListingRoomInput = z.input<typeof listingRoomSchema>;

export const listingCapacitySchema = z
  .object({
    maxGuests: intBetween(1, LISTING_MAX_GUESTS),
    /** Cho phép nửa phòng tắm (vd 1.5) */
    bathrooms: z
      .number({ error: M.required })
      .min(0, { error: M.outOfRange })
      .max(LISTING_MAX_BATHROOMS, { error: M.outOfRange })
      .multipleOf(0.5, { error: M.outOfRange }),
    /** Số phòng ngủ và số giường được tính từ danh sách này */
    rooms: z.array(listingRoomSchema).min(1, { error: M.bedsRequired }).max(LISTING_MAX_ROOMS),
  })
  .refine((data) => data.rooms.some((room) => room.beds.length > 0), {
    path: ['rooms'],
    error: M.bedsRequired,
  });
export type ListingCapacityInput = z.input<typeof listingCapacitySchema>;

// Bước 4: tiện nghi

export const listingAmenitiesSchema = z.object({
  amenityIds: z.array(z.uuid()).max(LISTING_AMENITIES_MAX),
});
export type ListingAmenitiesInput = z.infer<typeof listingAmenitiesSchema>;

// Bước 5: ảnh

export const listingPhotoUploadSchema = imageUploadRequestSchema(LISTING_PHOTO_MAX_BYTES);

export const listingPhotoConfirmSchema = z.object({
  key: z.string().min(1).max(256),
  /** Kích thước ảnh do trình duyệt đọc được, để trang chi tiết dựng layout trước khi ảnh tải xong */
  width: z.number().int().positive().max(20_000).optional(),
  height: z.number().int().positive().max(20_000).optional(),
});
export type ListingPhotoConfirmInput = z.infer<typeof listingPhotoConfirmSchema>;

/** Thứ tự ảnh mới; ảnh đầu tiên là ảnh bìa. Phải liệt kê đủ mọi ảnh của listing. */
export const listingPhotoOrderSchema = z.object({
  photoIds: z.array(z.uuid()).max(LISTING_PHOTOS_MAX),
});
export type ListingPhotoOrderInput = z.infer<typeof listingPhotoOrderSchema>;

// Bước 6: tiêu đề, mô tả

export const listingDescriptionSchema = z.object({
  title: requiredText(LISTING_TITLE_MAX_LENGTH),
  description: requiredText(LISTING_DESCRIPTION_MAX_LENGTH),
});
export type ListingDescriptionInput = z.infer<typeof listingDescriptionSchema>;

// Bước 7: giá

export const listingPricingSchema = z.object({
  basePrice: priceField,
  /** Áp dụng từ 7 đêm. null là không giảm. */
  weeklyDiscountPercent: discountField,
  /** Áp dụng từ 28 đêm. null là không giảm. */
  monthlyDiscountPercent: discountField,
  newListingPromoEnabled: z.boolean(),
});
export type ListingPricingInput = z.infer<typeof listingPricingSchema>;

// Bước 8: hình thức đặt

export const listingBookingSchema = z
  .object({
    instantBook: z.boolean(),
    /** Chỉ cho Instant Book với khách đã có chuyến đi tốt (H4) */
    instantBookRequiresGoodTrackRecord: z.boolean(),
    minNights: intBetween(1, LISTING_MAX_NIGHTS),
    maxNights: intBetween(1, LISTING_MAX_NIGHTS),
  })
  .refine((data) => data.minNights <= data.maxNights, {
    path: ['minNights'],
    error: M.minNightsAboveMax,
  });
export type ListingBookingInput = z.infer<typeof listingBookingSchema>;

// Bước 9: chính sách hủy, nội quy, giờ nhận/trả phòng

export const listingRulesSchema = z.object({
  cancellationPolicy: z.enum(CANCELLATION_POLICIES, { error: M.required }),
  checkInStartTime: timeOfDayField,
  /** null là nhận phòng muộn lúc nào cũng được */
  checkInEndTime: timeOfDayField.nullable(),
  checkOutTime: timeOfDayField,
  petsAllowed: z.boolean(),
  smokingAllowed: z.boolean(),
  eventsAllowed: z.boolean(),
  additionalRules: optionalText(LISTING_RULES_MAX_LENGTH),
  /** Hướng dẫn nhận phòng (mã cửa, chỗ để xe...): chỉ khách đã được xác nhận mới thấy. Bỏ trống key thì giữ nguyên. */
  checkInInstructions: optionalText(LISTING_CHECK_IN_INSTRUCTIONS_MAX_LENGTH).optional(),
});
export type ListingRulesInput = z.input<typeof listingRulesSchema>;

// Lịch & giá (H3)

/** Số ngày tối đa trong một lần xem hoặc sửa lịch */
export const CALENDAR_MAX_RANGE_DAYS = 366;

/** Khoảng ngày hợp lệ: `to` không trước `from` và không dài quá CALENDAR_MAX_RANGE_DAYS */
function isValidRange(data: { from: string; to: string }) {
  const span = daysBetween(data.from, data.to);
  return span >= 0 && span < CALENDAR_MAX_RANGE_DAYS;
}
const rangeError = { path: ['to'], error: M.dateRangeInvalid };

/** Xem lịch từ `from` tới `to` (tính cả hai ngày) */
export const calendarQuerySchema = z
  .object({ from: dateField, to: dateField })
  .refine(isValidRange, rangeError);
export type CalendarQuery = z.infer<typeof calendarQuerySchema>;

/**
 * Sửa các ngày từ `from` tới `to` (tính cả hai ngày). Trường nào không gửi thì giữ nguyên.
 * priceOverride = null là bỏ giá riêng, quay về giá gốc.
 */
export const calendarUpdateSchema = z
  .object({
    from: dateField,
    to: dateField,
    isBlocked: z.boolean().optional(),
    priceOverride: priceField.nullable().optional(),
  })
  .refine(isValidRange, rangeError)
  .refine((data) => data.isBlocked !== undefined || data.priceOverride !== undefined, {
    path: ['isBlocked'],
    error: M.required,
  });
export type CalendarUpdateInput = z.infer<typeof calendarUpdateSchema>;

export interface CalendarDay {
  date: string;
  isBlocked: boolean;
  /** null là dùng giá gốc */
  priceOverride: number | null;
  /** Đã có booking giữ ngày này (không chặn hay bỏ chặn được) */
  booked: boolean;
}

export interface ListingCalendar {
  from: string;
  to: string;
  currency: string;
  basePrice: number | null;
  minNights: number;
  maxNights: number;
  /** Chỉ những ngày có thiết lập riêng hoặc đã có booking; ngày khác là mở và tính giá gốc */
  days: CalendarDay[];
}

// Tiện nghi (A4)

export interface AmenityDto {
  id: string;
  key: string;
  /** Tên theo ngôn ngữ, vd { "vi": "Bếp", "en": "Kitchen" } */
  name: Record<string, string>;
  /** Tên icon của lucide, vd "wifi" */
  icon: string | null;
}

export interface AmenityGroupDto {
  key: string;
  name: Record<string, string>;
  amenities: AmenityDto[];
}

// Admin quản lý tiện nghi (A4)

/** Khóa ổn định của nhóm/tiện nghi, dùng trong code và bộ lọc tìm kiếm; không sửa được sau khi tạo */
export const AMENITY_KEY_PATTERN = /^[a-z0-9_]{1,50}$/;
export const AMENITY_NAME_MAX_LENGTH = 60;
/** Tên icon lucide dạng kebab-case, vd "washing-machine" */
export const AMENITY_ICON_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const amenityKey = z.string().trim().regex(AMENITY_KEY_PATTERN, { error: M.keyInvalid });

/** Tên theo ngôn ngữ: tiếng Việt bắt buộc, tiếng Anh tùy chọn (chuỗi rỗng là không có) */
export const amenityNameSchema = z.object({
  vi: z.string().trim().min(1, { error: M.required }).max(AMENITY_NAME_MAX_LENGTH, { error: M.tooLong }),
  en: z.string().trim().max(AMENITY_NAME_MAX_LENGTH, { error: M.tooLong }).default(''),
});

/**
 * Chuỗi rỗng hoặc null là không có icon. Nhận cả null vì form web gửi dữ liệu đã parse (đã đổi
 * chuỗi rỗng thành null), rồi API parse lại bằng đúng schema này.
 */
const amenityIcon = z
  .string()
  .trim()
  .max(64, { error: M.iconInvalid })
  .refine((value) => value === '' || AMENITY_ICON_PATTERN.test(value), { error: M.iconInvalid })
  .nullable()
  .transform((value) => value || null);

export const createAmenityGroupSchema = z.object({ key: amenityKey, name: amenityNameSchema });
export type CreateAmenityGroupInput = z.infer<typeof createAmenityGroupSchema>;

export const updateAmenityGroupSchema = z.object({ name: amenityNameSchema });
export type UpdateAmenityGroupInput = z.infer<typeof updateAmenityGroupSchema>;

export const createAmenitySchema = z.object({
  key: amenityKey,
  groupId: z.uuid({ error: M.required }),
  name: amenityNameSchema,
  icon: amenityIcon,
});
export type CreateAmenityInput = z.infer<typeof createAmenitySchema>;

/** Sửa một phần: tên, icon, nhóm, ẩn/hiện */
export const updateAmenitySchema = z
  .object({
    groupId: z.uuid({ error: M.required }),
    name: amenityNameSchema,
    icon: amenityIcon,
    isActive: z.boolean(),
  })
  .partial();
export type UpdateAmenityInput = z.infer<typeof updateAmenitySchema>;

/** Thứ tự mới: toàn bộ id của các nhóm, hoặc của các tiện nghi trong một nhóm */
export const reorderSchema = z.object({ ids: z.array(z.uuid()).min(1).max(500) });
export type ReorderInput = z.infer<typeof reorderSchema>;

export interface AdminAmenity extends AmenityDto {
  groupId: string;
  position: number;
  isActive: boolean;
  /** Số listing đang chọn tiện nghi này */
  listingCount: number;
}

export interface AdminAmenityGroup {
  id: string;
  key: string;
  name: Record<string, string>;
  position: number;
  amenities: AdminAmenity[];
}

// Dữ liệu trả về

export interface ListingPhotoDto {
  id: string;
  url: string;
  position: number;
  width: number | null;
  height: number | null;
}

export interface ListingBedDto {
  type: BedType;
  quantity: number;
}

export interface ListingRoomDto {
  type: SpaceType;
  name: string | null;
  beds: ListingBedDto[];
}

export interface ListingLocationDto {
  osmPlaceId: string | null;
  formattedAddress: string;
  addressLine: string;
  ward: string | null;
  district: string | null;
  province: string;
  countryCode: string;
  postalCode: string | null;
  latitude: number;
  longitude: number;
}

/** Listing đầy đủ, cho host (wizard, sửa listing) và admin (duyệt) */
export interface ListingDetail {
  id: string;
  status: ListingStatus;
  /** Bước cao nhất đã hoàn thành trong wizard (0–10) */
  lastCompletedStep: number;
  /** Các bước còn thiếu thông tin, phải xong hết mới gửi duyệt được */
  missingSteps: ListingStep[];

  propertyType: PropertyType | null;
  roomType: RoomType | null;
  /** null khi chưa qua bước vị trí */
  location: ListingLocationDto | null;

  maxGuests: number;
  bedrooms: number;
  beds: number;
  bathrooms: number;
  rooms: ListingRoomDto[];
  amenityIds: string[];
  photos: ListingPhotoDto[];

  title: string | null;
  description: string | null;

  currency: string;
  basePrice: number | null;
  weeklyDiscountPercent: number | null;
  monthlyDiscountPercent: number | null;
  newListingPromoEnabled: boolean;

  instantBook: boolean;
  instantBookRequiresGoodTrackRecord: boolean;
  minNights: number;
  maxNights: number;

  cancellationPolicy: CancellationPolicy;
  checkInStartTime: string | null;
  checkInEndTime: string | null;
  checkOutTime: string | null;
  petsAllowed: boolean;
  smokingAllowed: boolean;
  eventsAllowed: boolean;
  additionalRules: string | null;
  checkInInstructions: string | null;

  /** Lý do bị từ chối hoặc bị admin ẩn */
  moderationReason: string | null;
  submittedAt: string | null;
  approvedAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Một dòng trong danh sách listing của host (H2) */
export interface HostListingSummary {
  id: string;
  status: ListingStatus;
  title: string | null;
  coverPhotoUrl: string | null;
  propertyType: PropertyType | null;
  province: string | null;
  lastCompletedStep: number;
  moderationReason: string | null;
  updatedAt: string;
}

/** Thông tin cho trang "Hôm nay" và danh sách listing của host */
export interface HostOverview {
  listings: HostListingSummary[];
  emailVerified: boolean;
  identityVerified: boolean;
  /** Khuyến mãi khai trương hiện hành (A6), để wizard hiện đúng con số */
  newListingPromo: { percent: number; bookings: number };
  /** Số đêm tối thiểu để được giảm giá theo tuần / theo tháng */
  weeklyDiscountMinNights: number;
  monthlyDiscountMinNights: number;
}

// Admin duyệt listing (A3)

export const adminListingsQuerySchema = paginationQuerySchema.extend({
  /** Mặc định: hàng chờ duyệt */
  status: z.enum(LISTING_STATUSES).default('PENDING_REVIEW'),
  /** Tìm theo tiêu đề, tỉnh/thành hoặc email host */
  q: z.string().trim().max(100).optional(),
});
export type AdminListingsQuery = z.infer<typeof adminListingsQuerySchema>;

export interface ListingHostDto {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  identityVerified: boolean;
}

export interface AdminListingListItem {
  id: string;
  status: ListingStatus;
  title: string | null;
  coverPhotoUrl: string | null;
  province: string | null;
  host: ListingHostDto;
  submittedAt: string | null;
  updatedAt: string;
}

export interface AdminListingDetail extends ListingDetail {
  host: ListingHostDto;
  /** Các thao tác duyệt, ẩn... trên listing này, mới nhất trước */
  history: {
    id: string;
    action: string;
    actor: { id: string; firstName: string; lastName: string } | null;
    metadata: Record<string, unknown> | null;
    createdAt: string;
  }[];
}

/** Lý do từ chối hoặc ẩn listing, hiện cho host */
export const listingModerationSchema = z.object({
  reason: requiredText(1000),
});
export type ListingModerationInput = z.infer<typeof listingModerationSchema>;
