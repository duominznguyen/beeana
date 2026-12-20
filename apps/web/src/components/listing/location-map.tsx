"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { APPROX_LOCATION_RADIUS_METERS, type GeoPosition } from "@beeana/shared";
import { Layer, Map as MapView, Marker, NavigationControl, Source } from "@vis.gl/react-maplibre";
import type { StyleSpecification } from "maplibre-gl";
import { MapPinIcon, TriangleAlertIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { circleRing } from "@/lib/map/geo";
import { maplibre } from "@/lib/map/maplibre";
import { loadMapStyle } from "@/lib/map/style";

const CIRCLE_COLOR = "#c2410c";

/**
 * Khu vực có chỗ ở: vòng tròn quanh vị trí gần đúng, đủ rộng để chứa vị trí thật.
 * Không cho phóng quá gần để vòng tròn không bị hiểu là một địa chỉ cụ thể.
 * `exact`: vị trí thật, ghim chính xác (chỉ cho khách có đặt phòng đã xác nhận).
 */
export default function LocationMap({ position, exact = false }: { position: GeoPosition; exact?: boolean }) {
  const t = useTranslations("ListingPage");
  const [style, setStyle] = useState<StyleSpecification | null>(null);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const circle = useMemo(
    () => ({
      type: "Feature" as const,
      properties: {},
      geometry: { type: "Polygon" as const, coordinates: [circleRing(position, APPROX_LOCATION_RADIUS_METERS)] },
    }),
    [position],
  );

  useEffect(() => {
    let cancelled = false;
    loadMapStyle()
      .then((loaded) => !cancelled && setStyle(loaded))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, []);

  if (failed) {
    return (
      <div className="flex size-full items-center justify-center bg-muted p-6 text-center text-sm text-muted-foreground">
        <p className="flex items-start gap-2">
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t("mapUnavailable")}
        </p>
      </div>
    );
  }
  if (!style) {
    return <Skeleton className="size-full rounded-none" />;
  }

  return (
    <MapView
      mapLib={maplibre}
      mapStyle={style}
      initialViewState={{ longitude: position.lng, latitude: position.lat, zoom: exact ? 16 : 14 }}
      style={{ width: "100%", height: "100%" }}
      minZoom={9}
      maxZoom={exact ? 19 : 15}
      scrollZoom={false}
      dragRotate={false}
      touchPitch={false}
      pitchWithRotate={false}
      renderWorldCopies={false}
      attributionControl={{ compact: true }}
      onLoad={() => setLoaded(true)}
      // Lỗi vài tile sau khi bản đồ đã hiện thì bỏ qua
      onError={() => !loaded && setFailed(true)}
    >
      <NavigationControl position="top-right" showCompass={false} />
      {exact ? (
        <Marker latitude={position.lat} longitude={position.lng} anchor="bottom">
          <MapPinIcon
            className="size-10 fill-primary text-primary-foreground drop-shadow-md"
            strokeWidth={1.5}
            aria-label={t("exactPin")}
          />
        </Marker>
      ) : (
        <Source id="listing-area" type="geojson" data={circle}>
          <Layer id="listing-area-fill" type="fill" paint={{ "fill-color": CIRCLE_COLOR, "fill-opacity": 0.18 }} />
          <Layer id="listing-area-line" type="line" paint={{ "line-color": CIRCLE_COLOR, "line-width": 2 }} />
        </Source>
      )}
    </MapView>
  );
}
