"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import {
  GEOCODING_QUERY_MIN,
  type GeocodingSuggestion,
  type GeoPosition,
  type ReverseGeocodingResult,
} from "@beeana/shared";
import { Map as MapView, Marker, NavigationControl, type MapRef } from "@vis.gl/react-maplibre";
import type { StyleSpecification } from "maplibre-gl";
import { MapPinIcon, SearchIcon, TriangleAlertIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch } from "@/lib/api/client";
import { maplibre } from "@/lib/map/maplibre";
import { loadMapStyle } from "@/lib/map/style";
import { cn } from "@/lib/utils";

/** Khi chưa có vị trí: toàn cảnh Việt Nam, gồm cả quần đảo Hoàng Sa và Trường Sa */
const OVERVIEW = { latitude: 14.6, longitude: 109, zoom: 3.6 };
const STREET_ZOOM = 17;

/**
 * Một lần chọn vị trí. `osmPlaceId` undefined = giữ nguyên; `addressLine` có khi chọn từ gợi ý;
 * `found` là địa chỉ tra được tại vị trí đó (undefined = chưa tra xong, null = không có địa chỉ).
 */
export interface PickedLocation {
  position: GeoPosition;
  osmPlaceId?: string | null;
  addressLine?: string | null;
  found?: ReverseGeocodingResult | null;
}

interface OsmLocationPickerProps {
  position: GeoPosition | null;
  onPick: (location: PickedLocation) => void;
  /** Không tải được bản đồ: bước vị trí chuyển sang nhập tay */
  onUnavailable: () => void;
  /** Không tìm / tra được địa chỉ: mở cho sửa tọa độ bằng tay */
  onSearchFailed: () => void;
}

/**
 * Tìm địa chỉ (Photon) và chỉnh vị trí bằng cách kéo ghim trên bản đồ MapLibre (tile OpenStreetMap).
 * Mọi lượt tìm và tra địa chỉ đi qua API của Beeana, nơi cache và giữ giới hạn tần suất.
 */
export default function OsmLocationPicker({
  position,
  onPick,
  onUnavailable,
  onSearchFailed,
}: OsmLocationPickerProps) {
  const t = useTranslations("Wizard.location");
  const mapRef = useRef<MapRef>(null);
  const loadedRef = useRef(false);
  const reverseRequest = useRef(0);
  const [style, setStyle] = useState<StyleSpecification | null>(null);
  const [reverseFailed, setReverseFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadMapStyle()
      .then((loaded) => !cancelled && setStyle(loaded))
      .catch(() => !cancelled && onUnavailable());
    return () => {
      cancelled = true;
    };
  }, [onUnavailable]);

  /** Tra địa chỉ tại vị trí; chỉ lấy kết quả của lần thả ghim mới nhất */
  async function lookUp(at: GeoPosition) {
    const request = ++reverseRequest.current;
    try {
      const { result } = await apiFetch<{ result: ReverseGeocodingResult | null }>(
        `/geocoding/reverse?lat=${at.lat}&lng=${at.lng}`,
      );
      if (request === reverseRequest.current) {
        setReverseFailed(false);
        onPick({ position: at, found: result });
      }
    } catch {
      if (request === reverseRequest.current) {
        setReverseFailed(true);
        onSearchFailed();
      }
    }
  }

  function moveTo(lat: number, lng: number) {
    const at = { lat, lng };
    onPick({ position: at, osmPlaceId: null });
    void lookUp(at);
  }

  function select(suggestion: GeocodingSuggestion) {
    const map = mapRef.current;
    if (map) {
      if (suggestion.bounds && suggestion.kind !== "address") {
        const [west, south, east, north] = suggestion.bounds;
        map.fitBounds([west, south, east, north], { padding: 40, maxZoom: STREET_ZOOM, duration: 800 });
      } else {
        map.flyTo({ center: [suggestion.position.lng, suggestion.position.lat], zoom: STREET_ZOOM, duration: 800 });
      }
    }
    onPick({ position: suggestion.position, osmPlaceId: suggestion.id, addressLine: suggestion.addressLine });
    void lookUp(suggestion.position);
  }

  return (
    <>
      <PlaceSearch onSelect={select} onFailed={onSearchFailed} />
      <div className="flex flex-col gap-2">
        <div className="h-80 overflow-hidden rounded-xl border">
          {style ? (
            <MapView
              ref={mapRef}
              mapLib={maplibre}
              mapStyle={style}
              initialViewState={
                position ? { latitude: position.lat, longitude: position.lng, zoom: STREET_ZOOM } : OVERVIEW
              }
              style={{ width: "100%", height: "100%" }}
              dragRotate={false}
              touchPitch={false}
              pitchWithRotate={false}
              attributionControl={{ compact: true }}
              cursor="crosshair"
              onLoad={() => {
                loadedRef.current = true;
              }}
              onError={() => {
                // Lỗi một vài tile sau khi bản đồ đã hiện thì bỏ qua; chưa hiện được gì thì chuyển sang nhập tay
                if (!loadedRef.current) {
                  onUnavailable();
                }
              }}
              onClick={(event) => moveTo(event.lngLat.lat, event.lngLat.lng)}
            >
              <NavigationControl position="top-right" showCompass={false} />
              {position && (
                <Marker
                  latitude={position.lat}
                  longitude={position.lng}
                  anchor="bottom"
                  draggable
                  onDragEnd={(event) => moveTo(event.lngLat.lat, event.lngLat.lng)}
                >
                  <MapPinIcon
                    className="size-10 cursor-grab fill-primary text-primary-foreground drop-shadow-md active:cursor-grabbing"
                    strokeWidth={1.5}
                    aria-label={t("pin")}
                  />
                </Marker>
              )}
            </MapView>
          ) : (
            <Skeleton className="size-full rounded-none" />
          )}
        </div>
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <MapPinIcon className="size-4 shrink-0" aria-hidden="true" />
          {t("dragHint")}
        </p>
        {reverseFailed && (
          <p role="alert" className="flex items-start gap-1.5 text-sm text-destructive">
            <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {t("reverseFailed")}
          </p>
        )}
      </div>
    </>
  );
}

function PlaceSearch({
  onSelect,
  onFailed,
}: {
  onSelect: (suggestion: GeocodingSuggestion) => void;
  onFailed: () => void;
}) {
  const t = useTranslations("Wizard.location");
  const inputId = useId();
  const listId = useId();
  const [input, setInput] = useState("");
  const [suggestions, setSuggestions] = useState<GeocodingSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [failed, setFailed] = useState(false);
  const query = input.trim();
  const visible = open && query.length >= GEOCODING_QUERY_MIN ? suggestions : [];

  useEffect(() => {
    if (query.length < GEOCODING_QUERY_MIN) {
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      apiFetch<GeocodingSuggestion[]>(`/geocoding/search?q=${encodeURIComponent(query)}`, {
        signal: controller.signal,
      })
        .then((found) => {
          setSuggestions(found);
          setActive(-1);
          setFailed(false);
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setSuggestions([]);
            setFailed(true);
            onFailed();
          }
        });
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, onFailed]);

  function choose(suggestion: GeocodingSuggestion) {
    setInput(suggestion.name);
    setOpen(false);
    onSelect(suggestion);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (visible.length === 0) {
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      setActive((current) => (current + delta + visible.length) % visible.length);
    } else if (event.key === "Enter" && active >= 0) {
      event.preventDefault();
      choose(visible[active]);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div className="relative flex flex-col gap-1.5">
      <Label htmlFor={inputId}>{t("search")}</Label>
      <div className="relative">
        <SearchIcon
          className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          id={inputId}
          role="combobox"
          aria-expanded={visible.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          autoComplete="off"
          className="pl-8"
          placeholder={t("searchPlaceholder")}
          value={input}
          onChange={(event) => {
            setInput(event.target.value);
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
        />
      </div>
      <ul
        id={listId}
        role="listbox"
        className={cn(
          "absolute top-full z-20 mt-1 w-full overflow-hidden rounded-lg border bg-popover shadow-md",
          visible.length === 0 && "hidden",
        )}
      >
        {visible.map((suggestion, index) => (
          <li
            key={suggestion.id}
            id={`${listId}-${index}`}
            role="option"
            aria-selected={index === active}
            onMouseDown={(event) => {
              event.preventDefault();
              choose(suggestion);
            }}
            className={cn("flex cursor-pointer flex-col px-3 py-2 text-sm hover:bg-muted", index === active && "bg-muted")}
          >
            <span className="font-medium">{suggestion.name}</span>
            {suggestion.context && <span className="text-muted-foreground">{suggestion.context}</span>}
          </li>
        ))}
      </ul>
      {failed && (
        <p role="alert" className="flex items-start gap-1.5 text-sm text-destructive">
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t("searchFailed")}
        </p>
      )}
    </div>
  );
}
