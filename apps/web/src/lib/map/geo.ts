import { formatBounds, parseBounds, type GeoBounds, type GeoPosition } from "@beeana/shared";

const EARTH_RADIUS_METERS = 6_371_008.8;

/**
 * Khung giới hạn bản đồ tìm kiếm: Việt Nam cùng hai quần đảo Hoàng Sa, Trường Sa và vùng biển quanh đó
 * ([[tây, nam], [đông, bắc]]).
 */
export const VIETNAM_MAX_BOUNDS: [[number, number], [number, number]] = [
  [97, 3],
  [121, 26],
];

/**
 * Đa giác xấp xỉ vòng tròn bán kính `radiusMeters` quanh `center`, dạng vòng tọa độ GeoJSON
 * [kinh độ, vĩ độ] (điểm cuối trùng điểm đầu).
 */
export function circleRing(center: GeoPosition, radiusMeters: number, sides = 64): [number, number][] {
  const angular = radiusMeters / EARTH_RADIUS_METERS;
  const lat = (center.lat * Math.PI) / 180;
  const lng = (center.lng * Math.PI) / 180;
  const ring: [number, number][] = [];
  for (let index = 0; index <= sides; index++) {
    const bearing = ((index % sides) / sides) * 2 * Math.PI;
    const pointLat = Math.asin(
      Math.sin(lat) * Math.cos(angular) + Math.cos(lat) * Math.sin(angular) * Math.cos(bearing),
    );
    const pointLng =
      lng +
      Math.atan2(
        Math.sin(bearing) * Math.sin(angular) * Math.cos(lat),
        Math.cos(angular) - Math.sin(lat) * Math.sin(pointLat),
      );
    ring.push([(pointLng * 180) / Math.PI, (pointLat * 180) / Math.PI]);
  }
  return ring;
}

/** Khoảng cách theo đường tròn lớn giữa hai điểm (mét) */
export function distanceMeters(a: GeoPosition, b: GeoPosition): number {
  const toRad = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(h));
}

/**
 * Khung đang hiện trên bản đồ → khung tìm kiếm: kẹp về ±180/±90 và làm tròn như trên URL,
 * để so sánh được với bbox trên URL. null nếu khung không hợp lệ (bản đồ chưa có kích thước).
 */
export function viewBounds(west: number, south: number, east: number, north: number): GeoBounds | null {
  const clamped: GeoBounds = [
    Math.max(-180, west),
    Math.max(-90, south),
    Math.min(180, east),
    Math.min(90, north),
  ];
  return parseBounds(formatBounds(clamped));
}

export function sameBounds(a: GeoBounds | null, b: GeoBounds | null): boolean {
  if (a === null || b === null) {
    return a === b;
  }
  return formatBounds(a) === formatBounds(b);
}
