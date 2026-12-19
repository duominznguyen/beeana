import type { GeoBounds, GeocodingSuggestion, GeoPosition } from "@beeana/shared";

/** Một điểm đến để tìm kiếm: tên hiện trên thanh tìm kiếm và khung bản đồ tương ứng */
export interface Destination {
  name: string;
  /** Dòng phụ, vd tỉnh */
  context: string;
  bounds: GeoBounds;
}

/**
 * Điểm đến phổ biến, hiện khi ô điểm đến còn trống hoặc khi không tìm được địa danh (Photon lỗi).
 * Khung cố định bao trung tâm và các khu lưu trú quanh đó.
 */
export const POPULAR_DESTINATIONS: Destination[] = [
  { name: "Đà Lạt", context: "Lâm Đồng", bounds: [108.36, 11.86, 108.56, 12.02] },
  { name: "Hội An", context: "Đà Nẵng", bounds: [108.27, 15.84, 108.4, 15.94] },
  { name: "Hà Nội", context: "Hà Nội", bounds: [105.74, 20.95, 105.92, 21.1] },
  { name: "TP. Hồ Chí Minh", context: "Thành phố Hồ Chí Minh", bounds: [106.6, 10.7, 106.8, 10.86] },
  { name: "Nha Trang", context: "Khánh Hòa", bounds: [109.12, 12.15, 109.25, 12.32] },
  { name: "Sa Pa", context: "Lào Cai", bounds: [103.78, 22.28, 103.9, 22.38] },
  { name: "Đà Nẵng", context: "Đà Nẵng", bounds: [108.12, 15.97, 108.3, 16.12] },
  { name: "Phú Quốc", context: "An Giang", bounds: [103.83, 9.98, 104.1, 10.47] },
  { name: "Vũng Tàu", context: "Thành phố Hồ Chí Minh", bounds: [107.04, 10.32, 107.14, 10.43] },
  { name: "Hạ Long", context: "Quảng Ninh", bounds: [106.96, 20.9, 107.15, 21.0] },
];

/** Bỏ dấu, đổi đ → d, viết thường: để "da lat" khớp "Đà Lạt" */
export function foldVietnamese(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

/** Điểm đến phổ biến khớp với chữ đang gõ (không phân biệt dấu) */
export function matchDestinations(query: string): Destination[] {
  const folded = foldVietnamese(query);
  if (folded === "") {
    return POPULAR_DESTINATIONS;
  }
  return POPULAR_DESTINATIONS.filter(
    (destination) =>
      foldVietnamese(destination.name).includes(folded) || foldVietnamese(destination.context).includes(folded),
  );
}

/** Nửa cạnh khung (độ) quanh một điểm không có khung, theo loại địa danh */
const HALF_SPAN: Record<GeocodingSuggestion["kind"], number> = {
  area: 0.08,
  place: 0.03,
  street: 0.02,
  address: 0.02,
};
/** Khung quá nhỏ (một tòa nhà, một con hẻm) thì nới ra để còn thấy chỗ ở xung quanh */
const MIN_HALF_SPAN = 0.015;

export function boundsAround({ lat, lng }: GeoPosition, halfSpan: number): GeoBounds {
  return [
    Math.max(-180, lng - halfSpan),
    Math.max(-90, lat - halfSpan),
    Math.min(180, lng + halfSpan),
    Math.min(90, lat + halfSpan),
  ];
}

/** Khung bản đồ để tìm quanh một gợi ý địa danh */
export function suggestionBounds(suggestion: GeocodingSuggestion): GeoBounds {
  if (!suggestion.bounds) {
    return boundsAround(suggestion.position, HALF_SPAN[suggestion.kind]);
  }
  const [west, south, east, north] = suggestion.bounds;
  if (east - west >= 2 * MIN_HALF_SPAN && north - south >= 2 * MIN_HALF_SPAN) {
    return suggestion.bounds;
  }
  const lngHalf = Math.max(MIN_HALF_SPAN, (east - west) / 2);
  const latHalf = Math.max(MIN_HALF_SPAN, (north - south) / 2);
  const lng = (west + east) / 2;
  const lat = (south + north) / 2;
  return [
    Math.max(-180, lng - lngHalf),
    Math.max(-90, lat - latHalf),
    Math.min(180, lng + lngHalf),
    Math.min(90, lat + latHalf),
  ];
}
