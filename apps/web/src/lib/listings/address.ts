import type { ReverseGeocodingResult } from "@beeana/shared";

/** Các ô địa chỉ host sửa ở bước "Vị trí" */
export interface AddressFields {
  addressLine: string;
  ward: string;
  district: string;
  province: string;
  countryCode: string;
  postalCode: string | null;
}

const normalize = (value: string) => value.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Điền địa chỉ tra được tại vị trí ghim vào các ô host đang sửa.
 * - Phường, tỉnh, mã bưu chính luôn theo vị trí mới.
 * - Số nhà + tên đường: lấy `addressLine` nếu có (host vừa chọn một gợi ý). Không thì chỉ đổi khi tên
 *   đường đã khác, và chỉ điền tên đường: số nhà OSM trả về là của đối tượng gần nhất, có thể là nhà
 *   bên cạnh, nên để host tự gõ.
 */
export function applyFoundAddress(
  current: AddressFields,
  found: ReverseGeocodingResult | null,
  addressLine?: string | null,
): AddressFields {
  const next = { ...current };
  if (addressLine) {
    next.addressLine = addressLine;
  } else if (found?.road && !normalize(current.addressLine).includes(normalize(found.road))) {
    next.addressLine = found.road;
  }
  if (!found) {
    return next;
  }
  const sameWard = found.ward !== null && found.ward === current.ward;
  return {
    ...next,
    ward: found.ward ?? current.ward,
    district: found.district ?? (sameWard ? current.district : ""),
    province: found.province ?? current.province,
    countryCode: found.countryCode,
    postalCode: found.postalCode ?? current.postalCode,
  };
}

/** Địa chỉ đầy đủ ghép từ các trường đã sửa, vd "12 Nguyễn Thái Học, Phường Hội An, Đà Nẵng" */
export function joinAddress(parts: { addressLine: string; ward: string; district: string; province: string }) {
  return [parts.addressLine, parts.ward, parts.district, parts.province]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(", ");
}
