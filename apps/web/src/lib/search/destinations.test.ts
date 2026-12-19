import type { GeocodingSuggestion } from "@beeana/shared";
import { describe, expect, it } from "vitest";
import { POPULAR_DESTINATIONS, foldVietnamese, matchDestinations, suggestionBounds } from "./destinations";

const suggestion = (overrides: Partial<GeocodingSuggestion>): GeocodingSuggestion => ({
  id: "N1",
  kind: "place",
  name: "Chợ Đà Lạt",
  context: "Đà Lạt, Lâm Đồng",
  position: { lat: 11.9425, lng: 108.4372 },
  bounds: null,
  addressLine: null,
  ...overrides,
});

describe("matchDestinations", () => {
  it("khớp không phân biệt dấu và hoa thường", () => {
    expect(foldVietnamese("Đà Lạt")).toBe("da lat");
    expect(matchDestinations("da lat").map((destination) => destination.name)).toEqual(["Đà Lạt"]);
    expect(matchDestinations("HỘI").map((destination) => destination.name)).toEqual(["Hội An"]);
  });

  it("ô trống thì gợi ý tất cả điểm đến phổ biến", () => {
    expect(matchDestinations("  ")).toBe(POPULAR_DESTINATIONS);
  });

  it("mọi khung đều hợp lệ và nằm trong Việt Nam", () => {
    for (const { name, bounds } of POPULAR_DESTINATIONS) {
      const [west, south, east, north] = bounds;
      expect(west < east && south < north, name).toBe(true);
      expect(west >= 102 && east <= 110 && south >= 8 && north <= 24, name).toBe(true);
    }
  });
});

describe("suggestionBounds", () => {
  it("dùng khung của địa danh khi đủ lớn", () => {
    const bounds: GeocodingSuggestion["bounds"] = [108.36, 11.86, 108.56, 12.02];
    expect(suggestionBounds(suggestion({ kind: "area", bounds }))).toEqual(bounds);
  });

  it("không có khung thì dựng khung quanh điểm theo loại", () => {
    const [west, south, east, north] = suggestionBounds(suggestion({ kind: "area" }));
    expect(east - west).toBeCloseTo(0.16);
    expect(north - south).toBeCloseTo(0.16);
    const place = suggestionBounds(suggestion({ kind: "place" }));
    expect(place[2] - place[0]).toBeCloseTo(0.06);
  });

  it("nới khung quá nhỏ theo từng chiều", () => {
    const [west, south, east, north] = suggestionBounds(
      suggestion({ kind: "street", bounds: [108.43, 11.94, 108.5, 11.9405] }),
    );
    expect(east - west).toBeCloseTo(0.07);
    expect(north - south).toBeCloseTo(0.03);
  });
});
