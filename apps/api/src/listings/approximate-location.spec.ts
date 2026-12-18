import { APPROX_MAX_METERS, APPROX_MIN_METERS, approximateLocation } from './approximate-location.js';

/** Khoảng cách giữa hai điểm (công thức haversine), tính bằng mét */
function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number) {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const a =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(a));
}

describe('approximateLocation', () => {
  const hoiAn = { lat: 15.8801, lng: 108.338 };

  it('luôn lệch khỏi vị trí thật trong khoảng 150–400 m', () => {
    for (let i = 0; i < 200; i++) {
      const { approxLatitude, approxLongitude } = approximateLocation(hoiAn.lat, hoiAn.lng);
      const distance = distanceMeters(hoiAn.lat, hoiAn.lng, approxLatitude, approxLongitude);
      expect(distance).toBeGreaterThan(APPROX_MIN_METERS - 2);
      expect(distance).toBeLessThan(APPROX_MAX_METERS + 2);
    }
  });

  it('dùng nguồn ngẫu nhiên được truyền vào', () => {
    // Hướng 0 (bắc), khoảng cách nhỏ nhất: chỉ vĩ độ tăng
    const result = approximateLocation(hoiAn.lat, hoiAn.lng, () => 0);
    expect(result.approxLongitude).toBeCloseTo(hoiAn.lng, 9);
    expect(distanceMeters(hoiAn.lat, hoiAn.lng, result.approxLatitude, hoiAn.lng)).toBeCloseTo(
      APPROX_MIN_METERS,
      0,
    );
  });
});
