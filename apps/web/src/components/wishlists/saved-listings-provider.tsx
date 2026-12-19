"use client";

import { createContext, use, useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { ApiError, apiFetch } from "@/lib/api/client";

/** unknown: chưa hỏi API; anonymous: chưa đăng nhập; ready: đã có danh sách listing đã lưu */
export type SavedStatus = "unknown" | "loading" | "anonymous" | "ready" | "error";

interface SavedListingsContext {
  status: SavedStatus;
  isSaved: (listingId: string) => boolean;
  /** Tải danh sách đã lưu nếu chưa tải; trả về trạng thái sau khi tải */
  ensureLoaded: () => Promise<SavedStatus>;
  /** Tải lại (vd sau khi gỡ một listing khỏi một danh sách, có thể nó vẫn còn ở danh sách khác) */
  reload: () => Promise<SavedStatus>;
  setSaved: (listingId: string, saved: boolean) => void;
}

const Context = createContext<SavedListingsContext | null>(null);

/**
 * Các listing người dùng đã thả tim, dùng chung cho mọi nút tim trên trang.
 * Chỉ hỏi API khi có nút tim đầu tiên hiện ra, nên trang không có nút tim không tốn request nào.
 */
export function SavedListingsProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SavedStatus>("unknown");
  const [saved, setSavedIds] = useState<ReadonlySet<string>>(new Set());
  const request = useRef<Promise<SavedStatus> | null>(null);

  const load = useCallback(() => {
    setStatus("loading");
    request.current = apiFetch<string[]>("/wishlists/saved")
      .then((ids) => {
        setSavedIds(new Set(ids));
        setStatus("ready");
        return "ready" as const;
      })
      .catch((error: unknown) => {
        const next = error instanceof ApiError && error.status === 401 ? "anonymous" : "error";
        // Lỗi tạm thời thì lần bấm sau thử lại
        if (next === "error") {
          request.current = null;
        }
        setStatus(next);
        return next;
      });
    return request.current;
  }, []);

  const ensureLoaded = useCallback(() => request.current ?? load(), [load]);

  const setSaved = useCallback((listingId: string, value: boolean) => {
    setSavedIds((current) => {
      const next = new Set(current);
      if (value) {
        next.add(listingId);
      } else {
        next.delete(listingId);
      }
      return next;
    });
  }, []);

  const value = useMemo<SavedListingsContext>(
    () => ({ status, isSaved: (id) => saved.has(id), ensureLoaded, reload: load, setSaved }),
    [status, saved, ensureLoaded, load, setSaved],
  );

  return <Context value={value}>{children}</Context>;
}

export function useSavedListings(): SavedListingsContext {
  const context = use(Context);
  if (!context) {
    throw new Error("useSavedListings must be used inside SavedListingsProvider");
  }
  return context;
}
