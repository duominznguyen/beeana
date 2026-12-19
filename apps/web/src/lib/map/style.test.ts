import type { StyleSpecification } from "maplibre-gl";
import { describe, expect, it } from "vitest";
import { isExpressionFilter, localizeStyle } from "./style";

const style = {
  version: 8,
  sources: {},
  layers: [
    {
      id: "label_city",
      type: "symbol",
      source: "openmaptiles",
      "source-layer": "place",
      layout: { "text-field": ["coalesce", ["get", "name_en"], ["get", "name"]] },
    },
    {
      id: "road_shield",
      type: "symbol",
      source: "openmaptiles",
      "source-layer": "transportation_name",
      layout: { "text-field": ["to-string", ["get", "ref"]] },
    },
    {
      id: "boundary_disputed",
      type: "line",
      source: "openmaptiles",
      "source-layer": "boundary",
      filter: ["all", ["!=", ["get", "maritime"], 1], ["==", ["get", "disputed"], 1]],
    },
    {
      id: "boundary_2",
      type: "line",
      source: "openmaptiles",
      "source-layer": "boundary",
      filter: ["all", ["==", ["get", "admin_level"], 2], ["!=", ["get", "disputed"], 1]],
    },
  ],
} as StyleSpecification;

describe("localizeStyle", () => {
  it("đổi nhãn sang tên tiếng Việt, giữ nhãn số hiệu đường", () => {
    const [city, shield] = localizeStyle(style).layers;
    expect(city.type === "symbol" && city.layout).toEqual({
      "text-field": ["coalesce", ["get", "name:vi"], ["get", "name"]],
    });
    expect(shield.type === "symbol" && shield.layout).toEqual({ "text-field": ["to-string", ["get", "ref"]] });
  });

  it("ẩn nhãn gốc ở Hoàng Sa, Trường Sa và thêm nhãn tiếng Việt", () => {
    const result = localizeStyle(style);
    const [city, shield, disputed] = result.layers;
    expect(city.type === "symbol" && city.filter).toEqual(["!", ["within", expect.any(Object)]]);
    expect(shield.type === "symbol" && shield.filter).toEqual(["!", ["within", expect.any(Object)]]);
    expect(disputed.type === "line" && disputed.filter).toEqual(style.layers[2].type === "line" && style.layers[2].filter);

    const label = result.layers.at(-1);
    expect(label?.id).toBe("beeana_vietnam_archipelagos");
    const source = result.sources[label?.type === "symbol" ? label.source : ""];
    expect(JSON.stringify(source)).toContain("Quần đảo Hoàng Sa");
    expect(JSON.stringify(source)).toContain("Quần đảo Trường Sa");
  });

  it("ẩn ranh giới tranh chấp, giữ ranh giới quốc gia", () => {
    const layers = localizeStyle(style).layers;
    expect(layers[2].layout).toEqual({ visibility: "none" });
    expect(layers[3].layout).toBeUndefined();
  });
});

describe("isExpressionFilter", () => {
  it("phân biệt filter expression với filter cú pháp cũ", () => {
    expect(isExpressionFilter(["==", ["get", "class"], "city"])).toBe(true);
    expect(isExpressionFilter(["all", ["has", "iata"]])).toBe(true);
    expect(isExpressionFilter(["match", ["get", "class"], ["airport"], true, false])).toBe(true);
    expect(isExpressionFilter(["==", "class", "city"])).toBe(false);
    expect(isExpressionFilter(["all", ["==", "class", "city"], ["!in", "rank", 1, 2]])).toBe(false);
  });
});
