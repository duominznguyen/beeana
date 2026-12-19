"use client";

import {
  AdvancedMarker,
  APILoadingStatus,
  APIProvider,
  Map,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
  type MapMouseEvent,
} from "@vis.gl/react-google-maps";
import { MapPinIcon, SearchIcon, TriangleAlertIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { parseAddress, type AddressComponent, type ParsedAddress } from "@/lib/listings/address";
import { cn } from "@/lib/utils";

/** Trung tâm bản đồ khi chưa có vị trí: Hà Nội */
const DEFAULT_CENTER = { lat: 21.0285, lng: 105.8542 };

export interface LatLng {
  lat: number;
  lng: number;
}

/** Vị trí chọn được: từ gợi ý địa chỉ (đủ thông tin) hoặc từ kéo ghim (địa chỉ có thể thiếu) */
export interface PickedLocation {
  position: LatLng;
  googlePlaceId: string | null;
  address: ParsedAddress | null;
}

interface GoogleLocationPickerProps {
  apiKey: string;
  mapId: string;
  position: LatLng | null;
  onPick: (location: PickedLocation) => void;
  /** Google từ chối key hoặc không tải được Maps: bước vị trí chuyển sang nhập tay */
  onUnavailable: () => void;
  /** Không lấy được gợi ý địa chỉ (bản đồ có thể vẫn dùng được): mở cho nhập tọa độ tay */
  onSearchFailed: () => void;
}

/**
 * Tìm địa chỉ bằng Places API (New) và chỉnh vị trí bằng cách kéo ghim trên bản đồ.
 * Mỗi lượt gõ tìm dùng chung một session token tới khi chọn xong một địa chỉ (Google tính phí theo session).
 */
export function GoogleLocationPicker({
  apiKey,
  mapId,
  position,
  onPick,
  onUnavailable,
  onSearchFailed,
}: GoogleLocationPickerProps) {
  const t = useTranslations("Wizard.location");
  const [focus, setFocus] = useState(0);

  return (
    <APIProvider apiKey={apiKey} language="vi" region="VN" onError={onUnavailable}>
      <LoadingWatcher onUnavailable={onUnavailable} />
      <PlaceSearch
        onPick={(location) => {
          onPick(location);
          setFocus((value) => value + 1);
        }}
        onFailed={onSearchFailed}
      />
      <div className="flex flex-col gap-2">
        <div className="h-80 overflow-hidden rounded-xl border">
          <PickerMap mapId={mapId} position={position} focus={focus} onPick={onPick} />
        </div>
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <MapPinIcon className="size-4" aria-hidden="true" />
          {t("dragHint")}
        </p>
      </div>
    </APIProvider>
  );
}

declare global {
  interface Window {
    /** Google Maps gọi hàm toàn cục này khi xác thực key thất bại */
    gm_authFailure?: () => void;
  }
}

/**
 * Báo lên khi Google từ chối key (sai giới hạn referrer/API, chưa bật API hoặc billing) hoặc không
 * tải được Maps. Effect của component con chạy trước effect tải script của APIProvider, nên hook
 * `gm_authFailure` đã có sẵn khi Google xác thực key.
 */
function LoadingWatcher({ onUnavailable }: { onUnavailable: () => void }) {
  const status = useApiLoadingStatus();
  const failed = status === APILoadingStatus.AUTH_FAILURE || status === APILoadingStatus.FAILED;

  useEffect(() => {
    const previous = window.gm_authFailure;
    window.gm_authFailure = () => {
      previous?.();
      onUnavailable();
    };
    return () => {
      window.gm_authFailure = previous;
    };
  }, [onUnavailable]);

  useEffect(() => {
    if (failed) {
      onUnavailable();
    }
  }, [failed, onUnavailable]);

  return null;
}

function PickerMap({
  mapId,
  position,
  focus,
  onPick,
}: {
  mapId: string;
  position: LatLng | null;
  focus: number;
  onPick: (location: PickedLocation) => void;
}) {
  const reverseGeocode = useReverseGeocode();

  async function moveTo(lat: number, lng: number) {
    onPick({ position: { lat, lng }, googlePlaceId: null, address: null });
    const found = await reverseGeocode(lat, lng);
    if (found) {
      onPick({ position: { lat, lng }, googlePlaceId: found.placeId, address: found.address });
    }
  }

  function onMapClick(event: MapMouseEvent) {
    const latLng = event.detail.latLng;
    if (latLng) {
      void moveTo(latLng.lat, latLng.lng);
    }
  }

  return (
    <Map
      mapId={mapId}
      defaultCenter={position ?? DEFAULT_CENTER}
      defaultZoom={position ? 16 : 12}
      gestureHandling="greedy"
      disableDefaultUI
      zoomControl
      clickableIcons={false}
      onClick={onMapClick}
    >
      {position && (
        <AdvancedMarker
          position={position}
          draggable
          onDragEnd={(event) => {
            if (event.latLng) {
              void moveTo(event.latLng.lat(), event.latLng.lng());
            }
          }}
        />
      )}
      <Recenter position={position} focus={focus} />
    </Map>
  );
}

/** Đưa bản đồ tới vị trí mới mỗi khi chọn một địa chỉ từ ô tìm kiếm (không làm khi kéo ghim) */
function Recenter({ position, focus }: { position: LatLng | null; focus: number }) {
  const map = useMap();
  const handled = useRef(0);

  useEffect(() => {
    if (map && position && focus !== handled.current) {
      handled.current = focus;
      map.panTo(position);
      map.setZoom(17);
    }
  }, [map, focus, position]);

  return null;
}

/** Tra địa chỉ của một tọa độ (Geocoding API) */
function useReverseGeocode() {
  const geocoding = useMapsLibrary("geocoding");
  const geocoderRef = useRef<google.maps.Geocoder | null>(null);

  return async (lat: number, lng: number) => {
    if (!geocoding) {
      return null;
    }
    geocoderRef.current ??= new geocoding.Geocoder();
    try {
      const { results } = await geocoderRef.current.geocode({ location: { lat, lng }, language: "vi" });
      const best = results[0];
      if (!best) {
        return null;
      }
      const components: AddressComponent[] = best.address_components.map((component) => ({
        long: component.long_name,
        short: component.short_name,
        types: component.types,
      }));
      return { placeId: best.place_id, address: parseAddress(components, best.formatted_address) };
    } catch {
      return null;
    }
  };
}

function PlaceSearch({
  onPick,
  onFailed,
}: {
  onPick: (location: PickedLocation) => void;
  onFailed: () => void;
}) {
  const t = useTranslations("Wizard.location");
  const places = useMapsLibrary("places");
  const inputId = useId();
  const listId = useId();
  const tokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const [input, setInput] = useState("");
  const [suggestions, setSuggestions] = useState<google.maps.places.PlacePrediction[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  /** Google từ chối hoặc lỗi mạng: báo để host nhập tay ở các ô bên dưới */
  const [failed, setFailed] = useState(false);
  const query = input.trim();
  const visible = open && query.length >= 3 ? suggestions : [];

  useEffect(() => {
    if (!places || query.length < 3) {
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      tokenRef.current ??= new places.AutocompleteSessionToken();
      places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: query,
        sessionToken: tokenRef.current,
        includedRegionCodes: ["vn"],
        language: "vi",
        region: "vn",
      })
        .then(({ suggestions: found }) => {
          if (!cancelled) {
            setSuggestions(
              found.flatMap((suggestion) => (suggestion.placePrediction ? [suggestion.placePrediction] : [])),
            );
            setActive(-1);
            setFailed(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setSuggestions([]);
            setFailed(true);
            onFailed();
          }
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [places, query, onFailed]);

  async function select(prediction: google.maps.places.PlacePrediction) {
    setInput(prediction.text.text);
    setOpen(false);
    const place = prediction.toPlace();
    try {
      await place.fetchFields({ fields: ["id", "formattedAddress", "location", "addressComponents"] });
    } catch {
      setFailed(true);
      onFailed();
      return;
    } finally {
      // Lấy chi tiết địa chỉ xong (dù lỗi) là hết một session; lần tìm sau dùng token mới
      tokenRef.current = null;
    }
    if (!place.location) {
      return;
    }
    const components: AddressComponent[] = (place.addressComponents ?? []).map((component) => ({
      long: component.longText ?? "",
      short: component.shortText ?? "",
      types: component.types,
    }));
    onPick({
      position: { lat: place.location.lat(), lng: place.location.lng() },
      googlePlaceId: place.id,
      address: parseAddress(components, place.formattedAddress ?? prediction.text.text),
    });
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
      void select(visible[active]);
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
        {visible.map((prediction, index) => (
          <li
            key={prediction.placeId}
            id={`${listId}-${index}`}
            role="option"
            aria-selected={index === active}
            onMouseDown={(event) => {
              event.preventDefault();
              void select(prediction);
            }}
            className={cn(
              "flex cursor-pointer flex-col px-3 py-2 text-sm hover:bg-muted",
              index === active && "bg-muted",
            )}
          >
            <span className="font-medium">{prediction.mainText?.text ?? prediction.text.text}</span>
            {prediction.secondaryText && (
              <span className="text-muted-foreground">{prediction.secondaryText.text}</span>
            )}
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
