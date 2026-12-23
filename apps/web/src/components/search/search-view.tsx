"use client";

import { SEARCH_MAX_PAGE, todayInVietnam, type GeoBounds, type ListingCard, type SearchResult } from "@beeana/shared";
import { ChevronLeftIcon, ChevronRightIcon, ListIcon, MapIcon, SearchXIcon, TriangleAlertIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { ListingTile } from "@/components/listing/listing-tile";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { HeartButton } from "@/components/wishlists/heart-button";
import { apiFetch } from "@/lib/api/client";
import {
  EMPTY_FILTERS,
  countFilters,
  parseSearchState,
  pickFilters,
  serializeSearchState,
  type SearchState,
} from "@/lib/search/params";
import { useErrorMessage } from "@/lib/forms/messages";
import { useMediaQuery } from "@/lib/use-viewport";
import { cn } from "@/lib/utils";
import { FiltersDialog } from "./filters-dialog";
import { SearchBar, type SearchBarValue } from "./search-bar";

const ResultsMap = dynamic(() => import("./results-map"), {
  ssr: false,
  loading: () => <Skeleton className="size-full rounded-none" />,
});

type Response = { key: string; result: SearchResult; error?: undefined } | { key: string; result?: undefined; error: unknown };

/** Ghi trạng thái tìm kiếm lên URL; push để nút Back quay lại được, replace cho thao tác kéo bản đồ */
function navigate(state: SearchState, mode: "push" | "replace") {
  const query = serializeSearchState(state);
  const url = query ? `?${query}` : window.location.pathname;
  if (mode === "push") {
    window.history.pushState(null, "", url);
  } else {
    window.history.replaceState(null, "", url);
  }
}

/** Link tới trang chi tiết, mang theo ngày và số khách đang tìm */
function roomHref(listing: ListingCard, state: SearchState) {
  const params = new URLSearchParams();
  if (state.checkIn && state.checkOut) {
    params.set("checkIn", state.checkIn);
    params.set("checkOut", state.checkOut);
  }
  if (state.guests) {
    params.set("guests", String(state.guests));
  }
  const query = params.toString();
  return `/rooms/${listing.id}${query ? `?${query}` : ""}`;
}

/** Trang kết quả tìm kiếm (G1): mọi trạng thái nằm trên URL */
export function SearchView() {
  const t = useTranslations("Search");
  const errorMessage = useErrorMessage();
  const searchParams = useSearchParams();
  const today = todayInVietnam();
  const search = useMemo(
    () => parseSearchState(new URLSearchParams(searchParams.toString()), today),
    [searchParams, today],
  );
  const apiQuery = serializeSearchState(search, { forApi: true });
  const [attempt, setAttempt] = useState(0);
  const requestKey = `${apiQuery}#${attempt}`;
  const [response, setResponse] = useState<Response | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<"list" | "map">("list");
  // Trên điện thoại bản đồ ẩn sau nút "Hiện bản đồ": chưa bấm thì chưa tải MapLibre (khoảng 1 MB)
  const [mapRequested, setMapRequested] = useState(false);
  const isDesktop = useMediaQuery("(min-width: 64rem)");
  const mapPanel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    apiFetch<SearchResult>(`/listings/search${apiQuery ? `?${apiQuery}` : ""}`, { signal: controller.signal })
      .then((result) => setResponse({ key: requestKey, result }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setResponse({ key: requestKey, error });
        }
      });
    return () => controller.abort();
  }, [apiQuery, requestKey]);

  const loading = response?.key !== requestKey;
  // Đang tải trang mới thì vẫn giữ kết quả cũ (làm mờ) để bản đồ và lưới không nhảy
  const result = response?.result ?? null;
  const error = !loading && response?.error !== undefined ? response.error : null;
  const filters = pickFilters(search);
  const activeFilters = countFilters(filters);
  const pages = result ? Math.min(Math.ceil(result.total / result.pageSize), SEARCH_MAX_PAGE) : 0;

  function onSearch(value: SearchBarValue) {
    navigate({ ...search, ...value, page: 1 }, "push");
  }

  function onBoundsChange(bbox: GeoBounds) {
    navigate({ ...search, bbox, place: null, page: 1 }, "replace");
  }

  function goToPage(page: number) {
    navigate({ ...search, page }, "push");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const barValue: SearchBarValue = {
    place: search.place,
    bbox: search.bbox,
    checkIn: search.checkIn,
    checkOut: search.checkOut,
    guests: search.guests,
  };

  return (
    <div className="flex flex-1 flex-col">
      <div className="border-b px-4 py-3 sm:px-6">
        <div className="mx-auto flex w-full max-w-screen-2xl flex-col gap-3 md:flex-row md:items-center">
          {/* Đổi key khi URL đổi (nút Back) để thanh tìm kiếm hiện đúng giá trị trên URL */}
          <SearchBar key={serializeSearchState({ ...search, ...EMPTY_FILTERS, page: 1 })} defaultValue={barValue} onSearch={onSearch} compact />
          <FiltersDialog
            value={filters}
            withDates={search.checkIn !== null}
            onApply={(next) => navigate({ ...search, ...next, page: 1 }, "push")}
          />
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-screen-2xl flex-1">
        <section
          aria-labelledby="search-results-heading"
          className={cn("flex w-full flex-col gap-6 px-4 py-6 sm:px-6 lg:w-3/5", mobileView === "map" && "hidden lg:flex")}
        >
          <div className="flex flex-col gap-1" aria-live="polite">
            <h1 id="search-results-heading" className="text-lg font-semibold">
              {result === null
                ? t("loading")
                : result.truncated
                  ? t("countTruncated", { count: result.total })
                  : t("count", { count: result.total })}
            </h1>
            {result && result.total > 0 && (
              <p className="text-sm text-muted-foreground">
                {search.checkIn ? t("pricesForStay") : t("pricesPerNight")}
                {result.truncated && ` ${t("truncatedHint")}`}
              </p>
            )}
          </div>

          {error !== null && (
            <div role="alert" className="flex flex-col items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
              <p className="flex items-start gap-2 text-destructive">
                <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {errorMessage(error)}
              </p>
              <Button variant="outline" onClick={() => setAttempt((value) => value + 1)}>
                {t("retry")}
              </Button>
            </div>
          )}

          {result === null && error === null ? (
            <ResultsSkeleton />
          ) : result && result.items.length > 0 ? (
            <ul
              className={cn(
                "grid gap-x-6 gap-y-10 transition-opacity sm:grid-cols-2 xl:grid-cols-3",
                loading && "pointer-events-none opacity-50",
              )}
              aria-busy={loading}
            >
              {result.items.map((listing, index) => (
                <li key={listing.id}>
                  <ListingTile
                    listing={listing}
                    href={roomHref(listing, search)}
                    highlighted={listing.id === activeId}
                    onHover={setActiveId}
                    priority={index < 3}
                    action={<HeartButton listingId={listing.id} listingTitle={listing.title} />}
                  />
                </li>
              ))}
            </ul>
          ) : (
            result && (
              <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-16 text-center">
                <SearchXIcon className="size-10 text-muted-foreground" aria-hidden="true" />
                <h2 className="text-lg font-semibold">{t("emptyTitle")}</h2>
                <p className="max-w-md text-sm text-muted-foreground">{t("emptyHint")}</p>
                {activeFilters > 0 && (
                  <Button variant="outline" onClick={() => navigate({ ...search, ...EMPTY_FILTERS, page: 1 }, "push")}>
                    {t("clearFilters")}
                  </Button>
                )}
              </div>
            )
          )}

          {result && pages > 1 && (
            <nav aria-label={t("pagination")} className="flex items-center justify-center gap-4">
              <Button
                variant="outline"
                size="icon-lg"
                className="rounded-full"
                disabled={search.page <= 1 || loading}
                onClick={() => goToPage(search.page - 1)}
                aria-label={t("previousPage")}
              >
                <ChevronLeftIcon aria-hidden="true" />
              </Button>
              <span className="text-sm tabular-nums">{t("pageOf", { page: search.page, pages })}</span>
              <Button
                variant="outline"
                size="icon-lg"
                className="rounded-full"
                disabled={search.page >= pages || loading}
                onClick={() => goToPage(search.page + 1)}
                aria-label={t("nextPage")}
              >
                <ChevronRightIcon aria-hidden="true" />
              </Button>
            </nav>
          )}
        </section>

        <div
          ref={mapPanel}
          className={cn(
            "h-[calc(100dvh-4rem)] w-full scroll-mt-16 lg:sticky lg:top-16 lg:block lg:w-2/5",
            mobileView === "list" && "hidden",
          )}
        >
          {isDesktop || mapRequested ? (
            <ResultsMap
              items={result?.items ?? []}
              bbox={search.bbox}
              activeId={activeId}
              onActiveChange={setActiveId}
              onBoundsChange={onBoundsChange}
              hrefOf={(listing) => roomHref(listing, search)}
            />
          ) : null}
        </div>
      </div>

      <Button
        className="fixed bottom-6 left-1/2 z-30 h-11 -translate-x-1/2 rounded-full px-5 shadow-lg lg:hidden"
        onClick={() => {
          const next = mobileView === "list" ? "map" : "list";
          setMobileView(next);
          if (next === "map") setMapRequested(true);
          // Bản đồ cao bằng màn hình (trừ header): cuộn tới để thấy trọn bản đồ
          requestAnimationFrame(() =>
            next === "map" ? mapPanel.current?.scrollIntoView({ block: "start" }) : window.scrollTo({ top: 0 }),
          );
        }}
      >
        {mobileView === "list" ? (
          <>
            <MapIcon aria-hidden="true" />
            {t("showMap")}
          </>
        ) : (
          <>
            <ListIcon aria-hidden="true" />
            {t("showList")}
          </>
        )}
      </Button>
    </div>
  );
}

function ResultsSkeleton() {
  return (
    <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className="flex flex-col gap-3">
          <Skeleton className="aspect-square rounded-xl" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ))}
    </div>
  );
}

export function SearchViewSkeleton() {
  return (
    <div className="flex flex-1 flex-col">
      <div className="border-b px-4 py-3 sm:px-6">
        <Skeleton className="mx-auto h-16 w-full max-w-3xl rounded-full" />
      </div>
      <div className="mx-auto flex w-full max-w-screen-2xl flex-1">
        <div className="w-full px-4 py-6 sm:px-6 lg:w-3/5">
          <ResultsSkeleton />
        </div>
        <Skeleton className="hidden h-[calc(100dvh-4rem)] rounded-none lg:block lg:w-2/5" />
      </div>
    </div>
  );
}
