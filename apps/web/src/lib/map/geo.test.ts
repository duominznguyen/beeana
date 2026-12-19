import { describe, expect, it } from "vitest";
import { circleRing, distanceMeters, sameBounds, viewBounds } from "./geo";

describe("circleRing", () => {
  const center = { lat: 11.9404, lng: 108.4583 };

  it("khép kín và mọi điểm cách tâm đúng bán kính", () => {
    const ring = circleRing(center, 500);
    expect(ring).toHaveLength(65);
    expect(ring[0]).toEqual(ring[64]);
    for (const [lng, lat] of ring) {
      expect(distanceMeters(center, { lat, lng })).toBeCloseTo(500, 3);
    }
  });
});

describe("viewBounds", () => {
  it("kẹp về giới hạn và làm tròn như URL", () => {
    expect(viewBounds(-190, -95, 108.123456789, 12.000004)).toEqual([-180, -90, 108.12346, 12]);
  });

  it("khung suy biến là null", () => {
    expect(viewBounds(108, 12, 108, 12)).toBeNull();
  });
});

describe("sameBounds", () => {
  it("so sánh sau khi làm tròn", () => {
    expect(sameBounds([1, 2, 3, 4], [1.000001, 2, 3, 4])).toBe(true);
    expect(sameBounds([1, 2, 3, 4], [1.0001, 2, 3, 4])).toBe(false);
    expect(sameBounds(null, null)).toBe(true);
    expect(sameBounds(null, [1, 2, 3, 4])).toBe(false);
  });
});
