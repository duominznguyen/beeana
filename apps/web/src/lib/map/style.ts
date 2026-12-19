import type {
  ExpressionSpecification,
  GeoJSONSourceSpecification,
  LayerSpecification,
  StyleSpecification,
} from "maplibre-gl";

/**
 * Style bản đồ (vector tile từ dữ liệu OpenStreetMap). Mặc định OpenFreeMap: miễn phí, không cần key,
 * nhưng không cam kết duy trì; production có thể tự host tile (PMTiles) rồi đổi biến này.
 */
export const MAP_STYLE_URL =
  process.env.NEXT_PUBLIC_MAP_STYLE_URL || "https://tiles.openfreemap.org/styles/liberty";

/** Tên tiếng Việt nếu OSM có, không thì tên gốc (style mặc định ưu tiên tên tiếng Anh) */
const VIETNAMESE_LABEL = ["coalesce", ["get", "name:vi"], ["get", "name"]];

const usesName = (value: unknown) => JSON.stringify(value ?? null).includes('"name');
const isDisputed = (layer: LayerSpecification) =>
  "filter" in layer && JSON.stringify(layer.filter ?? null).includes('["==",["get","disputed"],1]');

/**
 * Vùng biển quanh hai quần đảo Hoàng Sa và Trường Sa (đã chừa Hải Nam, Palawan, Borneo).
 * Dữ liệu OSM ở đây có nhãn theo cách gọi của nước khác (vd "Tam Sa", tên tiếng Trung),
 * nên ẩn mọi nhãn bên trong và thay bằng nhãn tiếng Việt của Beeana.
 */
const VIETNAM_ARCHIPELAGOS = {
  type: "MultiPolygon",
  coordinates: [
    [[[110.8, 15.4], [113.2, 15.4], [113.2, 17.4], [110.8, 17.4], [110.8, 15.4]]],
    [
      [
        [111.3, 12.3], [114.6, 12.3], [116.7, 10.9], [116.7, 8.6], [114.6, 6.9],
        [113.5, 5.8], [112.2, 6.6], [111.3, 8.0], [111.3, 12.3],
      ],
    ],
  ],
};

const ARCHIPELAGO_SOURCE = "beeana-vietnam-archipelagos";

const ARCHIPELAGO_LABELS: GeoJSONSourceSpecification = {
  type: "geojson",
  data: {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: { name: "Quần đảo Hoàng Sa\n(Việt Nam)" },
        geometry: { type: "Point", coordinates: [111.9, 16.5] },
      },
      {
        type: "Feature",
        properties: { name: "Quần đảo Trường Sa\n(Việt Nam)" },
        geometry: { type: "Point", coordinates: [114.2, 10.0] },
      },
    ],
  },
};

const ARCHIPELAGO_LABEL_LAYER = {
  id: "beeana_vietnam_archipelagos",
  type: "symbol",
  source: ARCHIPELAGO_SOURCE,
  minzoom: 3.5,
  layout: {
    "text-field": ["get", "name"],
    "text-font": ["Noto Sans Italic"],
    "text-size": ["interpolate", ["linear"], ["zoom"], 4, 11, 8, 15],
    "text-max-width": 12,
    "text-allow-overlap": true,
  },
  paint: { "text-color": "#334155", "text-halo-color": "rgba(255,255,255,0.85)", "text-halo-width": 1.2 },
} as LayerSpecification;

const OUTSIDE_ARCHIPELAGOS: ExpressionSpecification = ["!", ["within", VIETNAM_ARCHIPELAGOS]];

/**
 * Filter viết theo cú pháp expression (mới) hay cú pháp cũ. Chỉ nối thêm điều kiện vào filter expression,
 * vì trộn hai cú pháp làm style lỗi. Rút gọn từ `isExpressionFilter` của @maplibre/maplibre-gl-style-spec.
 */
export function isExpressionFilter(filter: unknown): boolean {
  if (typeof filter === "boolean") {
    return true;
  }
  if (!Array.isArray(filter) || filter.length === 0) {
    return false;
  }
  switch (filter[0]) {
    case "has":
      return filter.length >= 2 && filter[1] !== "$id" && filter[1] !== "$type";
    case "in":
      return filter.length >= 3 && (typeof filter[1] !== "string" || Array.isArray(filter[2]));
    case "!in":
    case "!has":
    case "none":
      return false;
    case "==":
    case "!=":
    case ">":
    case ">=":
    case "<":
    case "<=":
      return filter.length !== 3 || Array.isArray(filter[1]) || Array.isArray(filter[2]);
    case "any":
    case "all":
      return filter.slice(1).every(isExpressionFilter);
    default:
      return true;
  }
}

function hideLabelsOnArchipelagos(layer: LayerSpecification): LayerSpecification {
  if (layer.type !== "symbol") {
    return layer;
  }
  if (layer.filter === undefined) {
    return { ...layer, filter: OUTSIDE_ARCHIPELAGOS } as LayerSpecification;
  }
  if (isExpressionFilter(layer.filter)) {
    return { ...layer, filter: ["all", layer.filter, OUTSIDE_ARCHIPELAGOS] } as LayerSpecification;
  }
  return layer;
}

/**
 * Chỉnh style cho người dùng Việt Nam:
 * - nhãn địa danh dùng tên tiếng Việt;
 * - ẩn đường ranh giới đang tranh chấp (OSM vẽ theo hiện trạng kiểm soát, không theo quan điểm Việt Nam);
 * - ở Hoàng Sa, Trường Sa: ẩn nhãn của dữ liệu gốc, hiện "Quần đảo Hoàng Sa/Trường Sa (Việt Nam)".
 */
export function localizeStyle(style: StyleSpecification): StyleSpecification {
  const layers = style.layers.map((layer): LayerSpecification => {
    if (isDisputed(layer)) {
      return { ...layer, layout: { ...layer.layout, visibility: "none" } } as LayerSpecification;
    }
    if (layer.type === "symbol" && usesName(layer.layout?.["text-field"])) {
      layer = { ...layer, layout: { ...layer.layout, "text-field": VIETNAMESE_LABEL } } as LayerSpecification;
    }
    return hideLabelsOnArchipelagos(layer);
  });
  return {
    ...style,
    sources: {
      ...style.sources,
      [ARCHIPELAGO_SOURCE]: ARCHIPELAGO_LABELS,
    },
    layers: [...layers, ARCHIPELAGO_LABEL_LAYER],
  };
}

let stylePromise: Promise<StyleSpecification> | null = null;

/** Tải style một lần cho cả phiên; lỗi thì lần sau tải lại */
export function loadMapStyle(): Promise<StyleSpecification> {
  stylePromise ??= fetch(MAP_STYLE_URL)
    .then((response) => {
      if (!response.ok) {
        throw new Error(`Map style HTTP ${response.status}`);
      }
      return response.json() as Promise<StyleSpecification>;
    })
    .then(localizeStyle)
    .catch((error: unknown) => {
      stylePromise = null;
      throw error;
    });
  return stylePromise;
}
