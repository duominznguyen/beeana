import { describe, expect, it } from "vitest";
import { chartScale } from "./chart";

describe("chartScale", () => {
  it("rounds the top of the axis up to a clean step", () => {
    expect(chartScale(3_400_000)).toEqual({
      max: 4_000_000,
      ticks: [0, 1_000_000, 2_000_000, 3_000_000, 4_000_000],
    });
    expect(chartScale(850_000)).toEqual({ max: 1_000_000, ticks: [0, 250_000, 500_000, 750_000, 1_000_000] });
    expect(chartScale(12_750_000).ticks).toEqual([0, 5_000_000, 10_000_000, 15_000_000]);
  });

  it("keeps an exact step as the top", () => {
    expect(chartScale(2_000_000).max).toBe(2_000_000);
  });

  it("still draws an axis without any earnings", () => {
    expect(chartScale(0)).toEqual({ max: 1, ticks: [0, 1] });
  });
});
