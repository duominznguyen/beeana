"use client";

import type { GeoPosition } from "@beeana/shared";
import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";

const LocationMap = dynamic(() => import("./location-map"), {
  ssr: false,
  loading: () => <Skeleton className="size-full rounded-none" />,
});

/** Bản đồ chỉ chạy ở trình duyệt (MapLibre cần WebGL) */
export function LocationSection({ position }: { position: GeoPosition }) {
  return (
    <div className="h-80 overflow-hidden rounded-2xl border sm:h-96">
      <LocationMap position={position} />
    </div>
  );
}
