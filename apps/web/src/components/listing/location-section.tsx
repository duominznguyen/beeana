"use client";

import type { GeoPosition } from "@beeana/shared";
import dynamic from "next/dynamic";
import { useRef } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { useNearViewport } from "@/lib/use-viewport";

const LocationMap = dynamic(() => import("./location-map"), {
  ssr: false,
  loading: () => <Skeleton className="size-full rounded-none" />,
});

/**
 * Bản đồ chỉ chạy ở trình duyệt (MapLibre cần WebGL) và chỉ tải khi cuộn gần tới, vì nằm cuối trang.
 * `exact`: ghim vị trí thật thay cho vòng tròn khu vực.
 */
export function LocationSection({ position, exact }: { position: GeoPosition; exact?: boolean }) {
  const container = useRef<HTMLDivElement>(null);
  const near = useNearViewport(container);
  return (
    <div ref={container} className="h-80 overflow-hidden rounded-2xl border sm:h-96">
      {near ? (
        <LocationMap position={position} exact={exact} />
      ) : (
        <Skeleton className="size-full rounded-none" />
      )}
    </div>
  );
}
