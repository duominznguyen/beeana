import { z } from 'zod';

/*
 * Tìm địa chỉ và tra địa chỉ từ tọa độ, dựa trên dữ liệu OpenStreetMap.
 * Trình duyệt gọi qua API của Beeana (không gọi thẳng Photon/Nominatim), để API cache kết quả
 * và giữ đúng giới hạn tần suất của các dịch vụ đó.
 */

export const GEOCODING_QUERY_MIN = 3;
export const GEOCODING_QUERY_MAX = 200;

export const geocodingSearchSchema = z.object({
  q: z.string().trim().min(GEOCODING_QUERY_MIN).max(GEOCODING_QUERY_MAX),
});
export type GeocodingSearchQuery = z.infer<typeof geocodingSearchSchema>;

export const geocodingReverseSchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});
export type GeocodingReverseQuery = z.infer<typeof geocodingReverseSchema>;

export interface GeoPosition {
  lat: number;
  lng: number;
}

/** Khung bao [tây, nam, đông, bắc] (kinh độ, vĩ độ) */
export type GeoBounds = [west: number, south: number, east: number, north: number];

/**
 * Loại gợi ý: `address` có số nhà, `street` là một con đường, `area` là địa danh hành chính
 * (tỉnh, phường, khu phố...), `place` là địa điểm khác (quán, khách sạn, hồ...).
 */
export type GeocodingSuggestionKind = 'address' | 'street' | 'area' | 'place';

export interface GeocodingSuggestion {
  /** Loại đối tượng OSM + id, vd "W37770763" */
  id: string;
  kind: GeocodingSuggestionKind;
  /** Dòng chính, vd "Hồ Hoàn Kiếm" hoặc "49 Nguyễn Thái Học" */
  name: string;
  /** Dòng phụ: khu vực, vd "Phố cổ Hội An, Hội An, Đà Nẵng" */
  context: string;
  position: GeoPosition;
  /** Có với đường, địa danh có diện tích: dùng để đưa bản đồ tới vừa khung */
  bounds: GeoBounds | null;
  /** Số nhà và tên đường nếu suy ra được, để điền sẵn; null với địa danh */
  addressLine: string | null;
}

/** Địa chỉ tại một tọa độ (thả ghim, chọn gợi ý) */
export interface ReverseGeocodingResult {
  osmPlaceId: string | null;
  /** Số nhà của đối tượng gần nhất: có thể là nhà bên cạnh, web không tự điền */
  houseNumber: string | null;
  road: string | null;
  ward: string | null;
  /** Từ 7/2025 Việt Nam bỏ cấp huyện, nên thường trống */
  district: string | null;
  province: string | null;
  countryCode: string;
  postalCode: string | null;
}
