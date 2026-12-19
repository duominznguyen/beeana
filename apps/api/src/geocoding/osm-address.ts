import type {
  GeoBounds,
  GeocodingSuggestion,
  GeocodingSuggestionKind,
  ReverseGeocodingResult,
} from '@beeana/shared';

/*
 * Chuyển kết quả Photon / Nominatim sang dạng của Beeana.
 * Dữ liệu OSM ở Việt Nam không đồng nhất (cùng là phường nhưng lúc nằm ở `district`, lúc ở `county`;
 * thành phố trực thuộc trung ương lúc là `state`, lúc là `city`), nên:
 * - gợi ý (Photon) chỉ dùng để hiển thị, lấy tọa độ và số nhà + tên đường;
 * - phường, tỉnh luôn lấy từ Nominatim reverse tại tọa độ đó (ổn định hơn).
 */

/** Một feature trong kết quả Photon (GeoJSON) */
export interface PhotonFeature {
  geometry: { type: string; coordinates: [number, number] };
  properties: {
    osm_type?: string;
    osm_id?: number;
    osm_key?: string;
    osm_value?: string;
    type?: string;
    name?: string;
    housenumber?: string;
    street?: string;
    locality?: string;
    district?: string;
    city?: string;
    county?: string;
    state?: string;
    countrycode?: string;
    /** [kinh độ 1, vĩ độ 1, kinh độ 2, vĩ độ 2] */
    extent?: [number, number, number, number];
  };
}

/** Kết quả /reverse của Nominatim (format=jsonv2, addressdetails=1) */
export interface NominatimReverse {
  osm_type?: string;
  osm_id?: number;
  display_name?: string;
  error?: string;
  address?: Record<string, string | undefined>;
}

const AREA_TYPES = new Set(['city', 'county', 'state', 'district', 'locality', 'country']);

/** Thành phố trực thuộc trung ương mà Nominatim không trả `state` (mã ISO 3166-2) */
const CENTRAL_CITIES: Record<string, string> = {
  'VN-HN': 'Hà Nội',
  'VN-SG': 'Hồ Chí Minh',
  'VN-DN': 'Đà Nẵng',
  'VN-HP': 'Hải Phòng',
  'VN-CT': 'Cần Thơ',
};

const PROVINCE_PREFIX = /^(Tỉnh|Thành phố|TP\.?)\s+/i;

function clean(value: string | undefined | null): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/** "Tỉnh Lâm Đồng" → "Lâm Đồng", "Thành phố Hồ Chí Minh" → "Hồ Chí Minh" */
export function provinceName(value: string | null): string | null {
  return value ? value.replace(PROVINCE_PREFIX, '').trim() || null : null;
}

function osmId(type: string | undefined, id: number | undefined): string | null {
  if (!type || id === undefined) {
    return null;
  }
  return `${type.charAt(0).toUpperCase()}${id}`;
}

function bounds(extent: PhotonFeature['properties']['extent']): GeoBounds | null {
  if (!extent || extent.length !== 4) {
    return null;
  }
  const [lng1, lat1, lng2, lat2] = extent;
  return [Math.min(lng1, lng2), Math.min(lat1, lat2), Math.max(lng1, lng2), Math.max(lat1, lat2)];
}

function suggestionKind(properties: PhotonFeature['properties']): GeocodingSuggestionKind {
  if (properties.housenumber) {
    return 'address';
  }
  if (properties.type === 'street') {
    return 'street';
  }
  if (
    properties.osm_key === 'place' ||
    properties.osm_key === 'boundary' ||
    AREA_TYPES.has(properties.type ?? '')
  ) {
    return 'area';
  }
  return 'place';
}

/** Gợi ý từ một feature Photon; null nếu không dùng được (ngoài Việt Nam, thiếu tên) */
export function fromPhotonFeature(feature: PhotonFeature): GeocodingSuggestion | null {
  const p = feature.properties;
  const id = osmId(p.osm_type, p.osm_id);
  const [lng, lat] = feature.geometry.coordinates;
  if (p.countrycode !== 'VN' || !id || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }

  const kind = suggestionKind(p);
  const street = clean(p.street);
  const houseNumber = clean(p.housenumber);
  const addressLine =
    houseNumber && street
      ? `${houseNumber} ${street}`
      : kind === 'street'
        ? clean(p.name)
        : kind === 'area'
          ? null
          : street;
  const name = clean(p.name) ?? addressLine;
  if (!name) {
    return null;
  }

  // Dòng phụ: số nhà + đường (nếu tên là quán/địa điểm), rồi các cấp khu vực, bỏ trùng
  const parts = [
    name !== addressLine ? addressLine : null,
    clean(p.locality),
    clean(p.district),
    clean(p.county),
    clean(p.city),
    provinceName(clean(p.state)),
  ];
  const seen = new Set([name.toLowerCase()]);
  const context = parts
    .filter((part): part is string => {
      if (!part || seen.has(part.toLowerCase())) {
        return false;
      }
      seen.add(part.toLowerCase());
      return true;
    })
    .join(', ');

  return { id, kind, name, context, position: { lat, lng }, bounds: bounds(p.extent), addressLine };
}

/** Bỏ gợi ý trùng (cùng tên và khu vực, vd một con đường bị chia thành nhiều đoạn trong OSM) */
export function dedupeSuggestions(suggestions: GeocodingSuggestion[]): GeocodingSuggestion[] {
  const seen = new Set<string>();
  return suggestions.filter((suggestion) => {
    const key = `${suggestion.name}|${suggestion.context}`.toLowerCase();
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

/** Tỉnh: `state`, rồi mã ISO của thành phố trực thuộc trung ương, rồi phần "Tỉnh/Thành phố …" trong địa chỉ đầy đủ */
function provinceOf(result: NominatimReverse): string | null {
  const address = result.address ?? {};
  const state = clean(address.state);
  if (state) {
    return provinceName(state);
  }
  const central = CENTRAL_CITIES[address['ISO3166-2-lvl4'] ?? ''];
  if (central) {
    return central;
  }
  const fromDisplay = (result.display_name ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter((part) => PROVINCE_PREFIX.test(part))
    .at(-1);
  return provinceName(fromDisplay ?? clean(address.city));
}

/** Địa chỉ từ kết quả Nominatim reverse; null khi không có địa chỉ (giữa biển...) */
export function fromNominatimReverse(result: NominatimReverse): ReverseGeocodingResult | null {
  if (result.error || !result.address) {
    return null;
  }
  const address = result.address;
  return {
    osmPlaceId: osmId(result.osm_type, result.osm_id),
    houseNumber: clean(address.house_number),
    road: clean(address.road ?? address.pedestrian ?? address.footway ?? address.path),
    ward: clean(
      address.suburb ?? address.quarter ?? address.village ?? address.town ?? address.city_district,
    ),
    district: null,
    province: provinceOf(result),
    countryCode: (clean(address.country_code) ?? 'vn').toUpperCase(),
    postalCode: clean(address.postcode),
  };
}
