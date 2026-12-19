"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { GeoBounds, ListingCard } from "@beeana/shared";
import { Map as MapView, Marker, NavigationControl, type MapRef } from "@vis.gl/react-maplibre";
import type { StyleSpecification } from "maplibre-gl";
import { TriangleAlertIcon, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { usePriceFormat } from "@/lib/format/use-price";
import { VIETNAM_MAX_BOUNDS, sameBounds, viewBounds } from "@/lib/map/geo";
import { maplibre } from "@/lib/map/maplibre";
import { loadMapStyle } from "@/lib/map/style";
import { cn } from "@/lib/utils";

/** Toàn cảnh Việt Nam khi chưa chọn khu vực */
const OVERVIEW = { longitude: 107.5, latitude: 15.8, zoom: 4.6 };
const FIT_PADDING = 40;
const CAMERA_DURATION_MS = 600;
/** Thêm một chút sau hiệu ứng di chuyển, cho chắc moveend của nó đã tới */
const CAMERA_SETTLE_MS = 400;
/** Chờ người dùng dừng tay (vd giữa các nấc cuộn chuột) rồi mới tìm lại */
const COMMIT_DELAY_MS = 350;

interface ResultsMapProps {
  items: ListingCard[];
  /** Khung đang tìm trên URL; null = cả nước */
  bbox: GeoBounds | null;
  /** Listing đang được trỏ tới (thẻ hoặc marker) */
  activeId: string | null;
  onActiveChange: (id: string | null) => void;
  /** Người dùng kéo hoặc phóng bản đồ xong: khung mới đang hiện */
  onBoundsChange: (bbox: GeoBounds) => void;
  hrefOf: (listing: ListingCard) => string;
}

/**
 * Bản đồ kết quả. URL là nguồn sự thật, bản đồ không bị điều khiển theo từng khung hình:
 * - người dùng kéo, cuộn, chụm hay bấm nút phóng to xong thì khung mới được ghi lên URL;
 * - URL đổi vì lý do khác (chọn điểm đến, nút Back) thì bản đồ đi tới khung mới. Lần di chuyển đó,
 *   cũng như lần đổi kích thước bản đồ, không được ghi ngược lên URL, nên không có vòng lặp.
 *   (Không dựa vào originalEvent được: MapLibre không gửi nó khi cuộn chuột hay bấm nút phóng to.)
 */
export default function ResultsMap({ items, bbox, activeId, onActiveChange, onBoundsChange, hrefOf }: ResultsMapProps) {
  const t = useTranslations("SearchMap");
  const { price, compactPrice } = usePriceFormat();
  const mapRef = useRef<MapRef>(null);
  /** Khung cuối cùng bản đồ đã đi tới hoặc đã báo lên URL */
  const lastBbox = useRef<GeoBounds | null>(bbox);
  /** Trước thời điểm này (performance.now), moveend là do code di chuyển bản đồ, không phải người dùng */
  const ignoreMovesUntil = useRef(0);
  /** Bản đồ vừa đổi kích thước: MapLibre gửi movestart/move/resize/moveend liền nhau */
  const resizing = useRef(false);
  const commitTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Bản đồ đang bị ẩn (kích thước 0, vd chế độ danh sách trên điện thoại) */
  const hidden = useRef(false);
  const [style, setStyle] = useState<StyleSpecification | null>(null);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = items.find((item) => item.id === selectedId) ?? null;

  useEffect(() => {
    let cancelled = false;
    loadMapStyle()
      .then((loaded) => !cancelled && setStyle(loaded))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => () => clearTimeout(commitTimer.current), []);

  /** Code đưa bản đồ tới một khung (null = toàn cảnh); lần di chuyển này không được ghi lên URL */
  function moveCamera(target: GeoBounds | null, duration: number) {
    const map = mapRef.current;
    if (!map) {
      return;
    }
    clearTimeout(commitTimer.current);
    ignoreMovesUntil.current = performance.now() + duration + CAMERA_SETTLE_MS;
    if (target) {
      map.fitBounds(target, { padding: FIT_PADDING, duration });
    } else {
      map.flyTo({ center: [OVERVIEW.longitude, OVERVIEW.latitude], zoom: OVERVIEW.zoom, duration });
    }
  }

  useEffect(() => {
    if (!loaded || sameBounds(bbox, lastBbox.current)) {
      return;
    }
    lastBbox.current = bbox;
    moveCamera(bbox, CAMERA_DURATION_MS);
  }, [bbox, loaded]);

  if (failed) {
    return (
      <div className="flex size-full items-center justify-center bg-muted p-6 text-center text-sm text-muted-foreground">
        <p className="flex items-start gap-2">
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t("unavailable")}
        </p>
      </div>
    );
  }
  if (!style) {
    return <Skeleton className="size-full rounded-none" />;
  }

  return (
    <div className="relative size-full">
      <MapView
        ref={mapRef}
        mapLib={maplibre}
        mapStyle={style}
        initialViewState={bbox ? { bounds: bbox, fitBoundsOptions: { padding: FIT_PADDING } } : OVERVIEW}
        style={{ width: "100%", height: "100%" }}
        maxBounds={VIETNAM_MAX_BOUNDS}
        renderWorldCopies={false}
        dragRotate={false}
        touchPitch={false}
        pitchWithRotate={false}
        attributionControl={{ compact: true }}
        onLoad={(event) => {
          hidden.current = event.target.getContainer().clientWidth === 0;
          setLoaded(true);
        }}
        onError={() => !loaded && setFailed(true)}
        onClick={() => setSelectedId(null)}
        onResize={(event) => {
          // moveend (nếu có) tới ngay trong cùng lượt; sau đó thì bỏ cờ, kẻo nuốt mất lần kéo tiếp theo
          resizing.current = true;
          queueMicrotask(() => {
            resizing.current = false;
          });
          // Tạo lúc đang ẩn thì khung ban đầu tính sai: hiện ra rồi mới đưa về đúng khung trên URL
          const hasSize = event.target.getContainer().clientWidth > 0;
          if (hasSize && hidden.current) {
            requestAnimationFrame(() => moveCamera(lastBbox.current, 0));
          }
          hidden.current = !hasSize;
        }}
        onMoveStart={() => clearTimeout(commitTimer.current)}
        onMoveEnd={(event) => {
          const wasResize = resizing.current;
          resizing.current = false;
          const programmatic = !event.originalEvent && performance.now() < ignoreMovesUntil.current;
          if (!loaded || wasResize || programmatic) {
            return;
          }
          const bounds = event.target.getBounds();
          const next = viewBounds(bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth());
          if (next && !sameBounds(next, lastBbox.current)) {
            clearTimeout(commitTimer.current);
            commitTimer.current = setTimeout(() => {
              lastBbox.current = next;
              onBoundsChange(next);
            }, COMMIT_DELAY_MS);
          }
        }}
      >
        <NavigationControl position="top-right" showCompass={false} />
        {items.map((item) => {
          const active = item.id === activeId || item.id === selectedId;
          const amount = item.stay ? item.stay.total : item.basePrice;
          return (
            <Marker
              key={item.id}
              longitude={item.position.lng}
              latitude={item.position.lat}
              anchor="center"
              style={{ zIndex: active ? 2 : 1 }}
            >
              <button
                type="button"
                aria-label={t(item.stay ? "markerStay" : "markerNight", {
                  title: item.title,
                  price: price(amount, item.currency),
                })}
                aria-pressed={item.id === selectedId}
                onClick={(event) => {
                  event.stopPropagation();
                  setSelectedId(item.id);
                }}
                onMouseEnter={() => onActiveChange(item.id)}
                onMouseLeave={() => onActiveChange(null)}
                onFocus={() => onActiveChange(item.id)}
                onBlur={() => onActiveChange(null)}
                className={cn(
                  "rounded-full border bg-background px-2.5 py-1 text-sm font-semibold whitespace-nowrap shadow-md transition-transform outline-none hover:scale-110 focus-visible:ring-3 focus-visible:ring-ring/50",
                  active && "scale-110 border-foreground bg-foreground text-background",
                )}
              >
                {compactPrice(amount, item.currency)}
              </button>
            </Marker>
          );
        })}
      </MapView>
      {selected && (
        <div className="absolute inset-x-3 bottom-3 flex overflow-hidden rounded-xl border bg-background shadow-lg sm:inset-x-auto sm:left-3 sm:w-80">
          <Link href={hrefOf(selected)} className="flex min-w-0 flex-1 gap-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
            {selected.photoUrls[0] && (
              // eslint-disable-next-line @next/next/no-img-element -- ảnh từ kho file
              <img src={selected.photoUrls[0]} alt="" className="size-24 shrink-0 object-cover" />
            )}
            <span className="flex min-w-0 flex-col justify-center gap-1 py-2 pr-8 text-sm">
              <span className="line-clamp-2 font-medium">{selected.title}</span>
              <span className="font-semibold">
                {selected.stay
                  ? t("stayTotal", { price: price(selected.stay.total, selected.currency), nights: selected.stay.nights })
                  : t("perNight", { price: price(selected.basePrice, selected.currency) })}
              </span>
            </span>
          </Link>
          <button
            type="button"
            aria-label={t("closePreview")}
            onClick={() => setSelectedId(null)}
            className="absolute top-1.5 right-1.5 flex size-7 items-center justify-center rounded-full bg-background/90 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <XIcon className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
