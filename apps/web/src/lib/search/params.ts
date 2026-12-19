import {
  CANCELLATION_POLICIES,
  LISTING_MAX_BATHROOMS,
  LISTING_MAX_GUESTS,
  LISTING_MAX_NIGHTS,
  LISTING_MAX_ROOMS,
  LISTING_PRICE_MAX,
  ROOM_TYPES,
  SEARCH_AMENITIES_MAX,
  SEARCH_MAX_PAGE,
  daysBetween,
  formatBounds,
  parseBounds,
  type CancellationPolicy,
  type GeoBounds,
  type RoomType,
} from "@beeana/shared";

/*
 * Trạng thái trang tìm kiếm nằm trên URL (chia sẻ link, nút Back). Đọc lỏng từng trường:
 * một tham số sai chỉ bị bỏ qua, không làm hỏng cả trang.
 */

/** Bộ lọc trong dialog "Bộ lọc" */
export interface SearchFilters {
  priceMin: number | null;
  priceMax: number | null;
  roomTypes: RoomType[];
  amenities: string[];
  cancellationPolicies: CancellationPolicy[];
  minBedrooms: number | null;
  minBeds: number | null;
  minBathrooms: number | null;
  instantBook: boolean;
  superhost: boolean;
}

export interface SearchState extends SearchFilters {
  /** Tên điểm đến người dùng đã chọn, chỉ để hiện lại trên thanh tìm kiếm */
  place: string | null;
  /** Khung bản đồ; null = cả nước */
  bbox: GeoBounds | null;
  checkIn: string | null;
  checkOut: string | null;
  guests: number | null;
  page: number;
}

export const EMPTY_FILTERS: SearchFilters = {
  priceMin: null,
  priceMax: null,
  roomTypes: [],
  amenities: [],
  cancellationPolicies: [],
  minBedrooms: null,
  minBeds: null,
  minBathrooms: null,
  instantBook: false,
  superhost: false,
};

export const EMPTY_SEARCH: SearchState = {
  ...EMPTY_FILTERS,
  place: null,
  bbox: null,
  checkIn: null,
  checkOut: null,
  guests: null,
  page: 1,
};

const PLACE_MAX_LENGTH = 100;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const AMENITY_PATTERN = /^[a-z0-9_]{1,50}$/;

/** Ngày "YYYY-MM-DD" có thật (không phải 2027-02-30) */
function isDay(value: string): boolean {
  return DAY_PATTERN.test(value) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);
}

function count(value: string | null, min: number, max: number): number | null {
  if (value === null || !/^\d+$/.test(value)) {
    return null;
  }
  const parsed = Number(value);
  return parsed >= min && parsed <= max ? parsed : null;
}

function list<T extends string>(params: URLSearchParams, key: string, accept: (item: string) => item is T, max: number) {
  const items = params
    .getAll(key)
    .flatMap((value) => value.split(","))
    .map((item) => item.trim())
    .filter(accept);
  return [...new Set(items)].slice(0, max);
}

const isRoomType = (item: string): item is RoomType => (ROOM_TYPES as readonly string[]).includes(item);
const isPolicy = (item: string): item is CancellationPolicy => (CANCELLATION_POLICIES as readonly string[]).includes(item);
const isAmenity = (item: string): item is string => AMENITY_PATTERN.test(item);

/** Đọc URL thành trạng thái tìm kiếm; `today` là hôm nay theo giờ Việt Nam */
export function parseSearchState(params: URLSearchParams, today: string): SearchState {
  const checkIn = params.get("checkIn");
  const checkOut = params.get("checkOut");
  const stayValid =
    checkIn !== null &&
    checkOut !== null &&
    isDay(checkIn) &&
    isDay(checkOut) &&
    checkIn >= today &&
    daysBetween(checkIn, checkOut) >= 1 &&
    daysBetween(checkIn, checkOut) <= LISTING_MAX_NIGHTS;

  const priceMin = count(params.get("priceMin"), 0, LISTING_PRICE_MAX);
  const priceMax = count(params.get("priceMax"), 0, LISTING_PRICE_MAX);
  const bbox = params.get("bbox");
  const place = params.get("place")?.trim().slice(0, PLACE_MAX_LENGTH);

  return {
    place: place || null,
    bbox: bbox ? parseBounds(bbox) : null,
    checkIn: stayValid ? checkIn : null,
    checkOut: stayValid ? checkOut : null,
    guests: count(params.get("guests"), 1, LISTING_MAX_GUESTS),
    priceMin,
    // Khoảng giá ngược thì bỏ giá trần, giữ giá sàn
    priceMax: priceMin !== null && priceMax !== null && priceMax < priceMin ? null : priceMax,
    roomTypes: list(params, "roomTypes", isRoomType, ROOM_TYPES.length),
    amenities: list(params, "amenities", isAmenity, SEARCH_AMENITIES_MAX),
    cancellationPolicies: list(params, "cancellationPolicies", isPolicy, CANCELLATION_POLICIES.length),
    minBedrooms: count(params.get("minBedrooms"), 1, LISTING_MAX_ROOMS),
    minBeds: count(params.get("minBeds"), 1, LISTING_MAX_ROOMS),
    minBathrooms: count(params.get("minBathrooms"), 1, LISTING_MAX_BATHROOMS),
    instantBook: params.get("instantBook") === "true",
    superhost: params.get("superhost") === "true",
    page: count(params.get("page"), 1, SEARCH_MAX_PAGE) ?? 1,
  };
}

/**
 * Trạng thái → query string, thứ tự cố định để cùng một tìm kiếm luôn ra cùng một URL.
 * `forApi` bỏ tên điểm đến (API chỉ cần khung bản đồ).
 */
export function serializeSearchState(state: SearchState, { forApi = false } = {}): string {
  const params = new URLSearchParams();
  const set = (key: string, value: string | number | null | false) => {
    if (value !== null && value !== false && value !== "") {
      params.set(key, String(value));
    }
  };
  if (!forApi) {
    set("place", state.place);
  }
  set("bbox", state.bbox && formatBounds(state.bbox));
  if (state.checkIn && state.checkOut) {
    set("checkIn", state.checkIn);
    set("checkOut", state.checkOut);
  }
  set("guests", state.guests);
  set("priceMin", state.priceMin);
  set("priceMax", state.priceMax);
  set("roomTypes", state.roomTypes.join(","));
  set("amenities", state.amenities.join(","));
  set("cancellationPolicies", state.cancellationPolicies.join(","));
  set("minBedrooms", state.minBedrooms);
  set("minBeds", state.minBeds);
  set("minBathrooms", state.minBathrooms);
  set("instantBook", state.instantBook && "true");
  set("superhost", state.superhost && "true");
  set("page", state.page > 1 && state.page);
  // Dấu phẩy hợp lệ trong query string, để nguyên cho URL dễ đọc ("bbox=108.36,11.86,...")
  return params.toString().replaceAll("%2C", ",");
}

/** Số bộ lọc đang bật, cho huy hiệu trên nút "Bộ lọc" */
export function countFilters(filters: SearchFilters): number {
  return (
    (filters.priceMin !== null || filters.priceMax !== null ? 1 : 0) +
    filters.roomTypes.length +
    filters.amenities.length +
    filters.cancellationPolicies.length +
    [filters.minBedrooms, filters.minBeds, filters.minBathrooms].filter((value) => value !== null).length +
    (filters.instantBook ? 1 : 0) +
    (filters.superhost ? 1 : 0)
  );
}

/** Tách phần bộ lọc ra khỏi trạng thái tìm kiếm (để sửa trong dialog) */
export function pickFilters(state: SearchState): SearchFilters {
  return {
    priceMin: state.priceMin,
    priceMax: state.priceMax,
    roomTypes: state.roomTypes,
    amenities: state.amenities,
    cancellationPolicies: state.cancellationPolicies,
    minBedrooms: state.minBedrooms,
    minBeds: state.minBeds,
    minBathrooms: state.minBathrooms,
    instantBook: state.instantBook,
    superhost: state.superhost,
  };
}
