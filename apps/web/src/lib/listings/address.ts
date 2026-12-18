/** Một thành phần địa chỉ, gộp hai định dạng của Places API (New) và Geocoding API */
export interface AddressComponent {
  long: string;
  short: string;
  types: readonly string[];
}

export interface ParsedAddress {
  addressLine: string;
  ward: string;
  district: string;
  province: string;
  countryCode: string;
  postalCode: string | null;
}

function pick(components: readonly AddressComponent[], ...types: string[]): AddressComponent | undefined {
  for (const type of types) {
    const found = components.find((component) => component.types.includes(type));
    if (found) {
      return found;
    }
  }
  return undefined;
}

/**
 * Tách địa chỉ Google trả về thành các trường của listing, theo cách Google mô tả địa chỉ Việt Nam:
 * phường/xã là sublocality hoặc administrative_area_level_3, quận/huyện là administrative_area_level_2
 * (từ 7/2025 nhiều nơi không còn cấp này), tỉnh/thành phố là administrative_area_level_1.
 * Không có số nhà, tên đường thì lấy phần đầu của địa chỉ đầy đủ.
 */
export function parseAddress(components: readonly AddressComponent[], formattedAddress: string): ParsedAddress {
  const street = [pick(components, "street_number")?.long, pick(components, "route")?.long]
    .filter(Boolean)
    .join(" ");
  const premise = pick(components, "premise", "establishment", "point_of_interest")?.long;
  const ward = pick(components, "sublocality_level_1", "administrative_area_level_3", "sublocality", "neighborhood");
  const district = pick(components, "administrative_area_level_2");
  const province = pick(components, "administrative_area_level_1") ?? pick(components, "locality");

  return {
    addressLine: street || premise || formattedAddress.split(",")[0]?.trim() || "",
    ward: ward?.long ?? "",
    district: district?.long ?? "",
    province: province?.long ?? "",
    countryCode: pick(components, "country")?.short.toUpperCase() ?? "VN",
    postalCode: pick(components, "postal_code")?.long ?? null,
  };
}

/** Địa chỉ đầy đủ ghép từ các trường đã sửa, vd "12 Nguyễn Thái Học, Minh An, Hội An, Quảng Nam" */
export function joinAddress(parts: { addressLine: string; ward: string; district: string; province: string }) {
  return [parts.addressLine, parts.ward, parts.district, parts.province]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(", ");
}
