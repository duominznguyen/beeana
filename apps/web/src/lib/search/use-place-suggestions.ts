"use client";

import { GEOCODING_QUERY_MIN, type GeocodingSuggestion } from "@beeana/shared";
import { useEffect, useEffectEvent, useState } from "react";
import { apiFetch } from "@/lib/api/client";

const DEBOUNCE_MS = 350;

/**
 * Gợi ý địa danh (Photon qua API Beeana) cho chữ đang gõ: chờ người dùng ngừng gõ một chút rồi mới gọi,
 * hủy lượt gọi cũ khi chữ đổi. `onFailed` chạy khi không tìm được (mạng, Photon lỗi).
 */
export function usePlaceSuggestions(input: string, onFailed?: () => void) {
  const query = input.trim();
  const enabled = query.length >= GEOCODING_QUERY_MIN;
  const [result, setResult] = useState<{ query: string; suggestions: GeocodingSuggestion[]; failed: boolean }>({
    query: "",
    suggestions: [],
    failed: false,
  });
  const reportFailure = useEffectEvent(() => onFailed?.());

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      apiFetch<GeocodingSuggestion[]>(`/geocoding/search?q=${encodeURIComponent(query)}`, {
        signal: controller.signal,
      })
        .then((suggestions) => setResult({ query, suggestions, failed: false }))
        .catch(() => {
          if (!controller.signal.aborted) {
            setResult({ query, suggestions: [], failed: true });
            reportFailure();
          }
        });
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, enabled]);

  return {
    query,
    /** Gợi ý của lần tìm gần nhất; chữ quá ngắn thì rỗng */
    suggestions: enabled ? result.suggestions : [],
    /** Lần tìm gần nhất bị lỗi */
    failed: enabled && result.failed,
    /** Đang chờ kết quả cho đúng chữ đang gõ */
    pending: enabled && result.query !== query,
  };
}
