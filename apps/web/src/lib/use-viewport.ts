"use client";

import { useCallback, useEffect, useState, useSyncExternalStore, type RefObject } from "react";

/**
 * `true` khi phần tử đã vào (hoặc còn cách `rootMargin` là vào) khung nhìn, rồi giữ nguyên.
 * Để chỉ tải phần nặng (bản đồ MapLibre khoảng 1 MB) khi người dùng cuộn gần tới.
 */
export function useNearViewport(ref: RefObject<Element | null>, rootMargin = "400px"): boolean {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (near || !element) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true);
      },
      { rootMargin },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, rootMargin, near]);
  return near;
}

/** Media query của CSS, vd `(min-width: 64rem)` (breakpoint `lg`). Khi render ở server luôn là `false`. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}
