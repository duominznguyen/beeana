import { randomInt } from 'node:crypto';

/** Khoảng lệch của vị trí công khai so với vị trí thật, tính bằng mét */
export const APPROX_MIN_METERS = 150;
export const APPROX_MAX_METERS = 400;

const METERS_PER_DEGREE_LATITUDE = 111_320;

/** Số ngẫu nhiên trong [0, 1) từ nguồn ngẫu nhiên mật mã */
function secureRandom(): number {
  return randomInt(0, 2 ** 32) / 2 ** 32;
}

/**
 * Vị trí công khai của listing (G3): dời vị trí thật đi 150–400 m theo một hướng ngẫu nhiên.
 * Chỉ tính lại khi vị trí thật đổi; nếu mỗi lần lưu lại ra một điểm mới, lấy trung bình
 * nhiều điểm sẽ lần ra được vị trí thật.
 */
export function approximateLocation(
  latitude: number,
  longitude: number,
  random: () => number = secureRandom,
): { approxLatitude: number; approxLongitude: number } {
  const distance = APPROX_MIN_METERS + random() * (APPROX_MAX_METERS - APPROX_MIN_METERS);
  const bearing = random() * 2 * Math.PI;
  const metersPerDegreeLongitude =
    METERS_PER_DEGREE_LATITUDE * Math.cos((latitude * Math.PI) / 180);
  return {
    approxLatitude: latitude + (distance * Math.cos(bearing)) / METERS_PER_DEGREE_LATITUDE,
    approxLongitude: longitude + (distance * Math.sin(bearing)) / metersPerDegreeLongitude,
  };
}
