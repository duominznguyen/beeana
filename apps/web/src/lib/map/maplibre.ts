import * as maplibre from "maplibre-gl";

// MapLibre v6 chạy phần dựng tile trong web worker là một file riêng. Viết `new URL(..., import.meta.url)`
// để Turbopack xuất file worker ra asset và trỏ MapLibre tới đó; không có dòng này bản đồ báo
// "Worker failed to load". Chỉ import file này từ component client (worker không chạy ở server).
maplibre.setWorkerUrl(
  new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString(),
);

export { maplibre };
