"use client";

import {
  CALENDAR_MAX_RANGE_DAYS,
  addDays,
  daysBetween,
  todayInVietnam,
  type ListingAvailability,
  type NightlyRate,
  type StayQuote,
} from "@beeana/shared";
import { TriangleAlertIcon } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { StayCalendar } from "@/components/calendar/stay-calendar";
import { Stepper } from "@/components/forms/stepper";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch } from "@/lib/api/client";
import { dayToDate, monthOf } from "@/lib/calendar/month";
import { canCheckIn, canCheckOut, type StayDates, type StayRules } from "@/lib/calendar/stay-range";
import { useErrorMessage } from "@/lib/forms/messages";
import { usePriceFormat } from "@/lib/format/use-price";
import { cn } from "@/lib/utils";

export interface BookingPanelListing {
  id: string;
  currency: string;
  basePrice: number;
  maxGuests: number;
  minNights: number;
  maxNights: number;
  weeklyDiscountPercent: number | null;
  monthlyDiscountPercent: number | null;
  weeklyDiscountMinNights: number;
  monthlyDiscountMinNights: number;
  newListingPromoPercent: number | null;
}

type Loaded<T> = { key: string; data: T; error?: undefined } | { key: string; data?: undefined; error: unknown };

/** Các đêm cùng giá liền nhau gộp thành một dòng: "1.200.000 ₫ × 5 đêm" */
function groupRates(rates: NightlyRate[]) {
  const groups: { price: number; nights: number }[] = [];
  for (const rate of rates) {
    const last = groups.at(-1);
    if (last && last.price === rate.price) {
      last.nights++;
    } else {
      groups.push({ price: rate.price, nights: 1 });
    }
  }
  return groups;
}

/** Ghi ngày và số khách lên URL (không gọi server), để tải lại trang hay gửi link vẫn giữ lựa chọn */
function syncUrl(dates: StayDates, guests: number) {
  const params = new URLSearchParams(window.location.search);
  for (const key of ["checkIn", "checkOut", "guests"]) {
    params.delete(key);
  }
  if (dates.checkIn && dates.checkOut) {
    params.set("checkIn", dates.checkIn);
    params.set("checkOut", dates.checkOut);
  }
  if (guests > 1) {
    params.set("guests", String(guests));
  }
  const query = params.toString();
  window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
}

/**
 * Chọn ngày, số khách và xem giá (G3). Đặt phòng trực tuyến có ở GĐ 4, nên nút đặt đang tắt.
 * Ngày và số khách lấy từ URL (trang kết quả tìm kiếm truyền sang).
 */
export function BookingPanel({ listing }: { listing: BookingPanelListing }) {
  const t = useTranslations("BookingPanel");
  const format = useFormatter();
  const { price } = usePriceFormat();
  const errorMessage = useErrorMessage();
  const searchParams = useSearchParams();
  const today = todayInVietnam();
  const windowEnd = addDays(today, CALENDAR_MAX_RANGE_DAYS - 1);

  const [dates, setDates] = useState<StayDates>(() => {
    const checkIn = searchParams.get("checkIn");
    const checkOut = searchParams.get("checkOut");
    const valid =
      checkIn !== null &&
      checkOut !== null &&
      /^\d{4}-\d{2}-\d{2}$/.test(checkIn) &&
      /^\d{4}-\d{2}-\d{2}$/.test(checkOut) &&
      checkIn >= today &&
      checkOut > checkIn;
    return valid ? { checkIn, checkOut } : { checkIn: null, checkOut: null };
  });
  const [guests, setGuests] = useState(() => {
    const requested = Number(searchParams.get("guests"));
    return Number.isInteger(requested) && requested >= 1 ? Math.min(requested, listing.maxGuests) : 1;
  });
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [availability, setAvailability] = useState<Loaded<ListingAvailability> | null>(null);
  const [quote, setQuote] = useState<Loaded<StayQuote> | null>(null);

  const availabilityKey = `${listing.id}:${today}`;
  useEffect(() => {
    const controller = new AbortController();
    apiFetch<ListingAvailability>(`/listings/${listing.id}/availability?from=${today}&to=${windowEnd}`, {
      signal: controller.signal,
    })
      .then((data) => setAvailability({ key: availabilityKey, data }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setAvailability({ key: availabilityKey, error });
        }
      });
    return () => controller.abort();
  }, [listing.id, today, windowEnd, availabilityKey]);

  const days = availability?.key === availabilityKey ? availability.data?.days : undefined;
  const available = useMemo(() => new Set(days?.filter((day) => day.available).map((day) => day.date)), [days]);
  const rules: StayRules = {
    today,
    // Chưa tải xong lịch trống thì chưa cho chọn ngày nào
    isAvailable: (night) => available.has(night),
    minNights: listing.minNights,
    maxNights: listing.maxNights,
  };

  // Ngày lấy từ URL mà không còn trống (hoặc sai luật số đêm) thì bỏ, khi lịch trống đã tải xong
  const datesValid =
    dates.checkIn === null ||
    days === undefined ||
    (canCheckIn(dates.checkIn, rules) && (dates.checkOut === null || canCheckOut(dates.checkIn, dates.checkOut, rules)));
  const shown: StayDates = datesValid ? dates : { checkIn: null, checkOut: null };
  // Chờ lịch trống để không hỏi giá cho những ngày lấy từ URL mà đã kín
  const availabilitySettled = days !== undefined || (availability?.key === availabilityKey && availability.error !== undefined);
  const checkIn = availabilitySettled && shown.checkIn && shown.checkOut ? shown.checkIn : null;
  const checkOut = checkIn ? shown.checkOut : null;
  const quoteKey = checkIn && checkOut ? `${checkIn}:${checkOut}:${guests}` : null;

  useEffect(() => {
    if (!checkIn || !checkOut || !quoteKey) {
      return;
    }
    const controller = new AbortController();
    apiFetch<StayQuote>(`/listings/${listing.id}/quote?checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}`, {
      signal: controller.signal,
    })
      .then((data) => setQuote({ key: quoteKey, data }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setQuote({ key: quoteKey, error });
        }
      });
    return () => controller.abort();
  }, [listing.id, checkIn, checkOut, guests, quoteKey]);

  function changeDates(next: StayDates) {
    setDates(next);
    syncUrl(next, guests);
    if (next.checkIn && next.checkOut) {
      setCalendarOpen(false);
    }
  }

  function changeGuests(next: number) {
    setGuests(next);
    syncUrl(dates, next);
  }

  const currentQuote = quote?.key === quoteKey ? quote : null;
  const quoted = currentQuote?.data ?? null;
  const day = (value: string | null) =>
    value ? format.dateTime(dayToDate(value), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : t("addDate");
  const strong = (chunks: ReactNode) => <strong className="text-xl font-semibold">{chunks}</strong>;
  const offers = [
    listing.weeklyDiscountPercent && t("weeklyOffer", { percent: listing.weeklyDiscountPercent, nights: listing.weeklyDiscountMinNights }),
    listing.monthlyDiscountPercent && t("monthlyOffer", { percent: listing.monthlyDiscountPercent, nights: listing.monthlyDiscountMinNights }),
    listing.newListingPromoPercent && t("promoOffer", { percent: listing.newListingPromoPercent }),
  ].filter(Boolean);

  return (
    <section aria-labelledby="booking-panel-title" className="flex flex-col gap-4 rounded-2xl border p-6 shadow-lg">
      <h2 id="booking-panel-title" className="sr-only">
        {t("title")}
      </h2>
      <p aria-live="polite">
        {quoted
          ? t.rich("stayTotal", { total: price(quoted.total, listing.currency), nights: quoted.nights, strong })
          : t.rich("perNight", { price: price(listing.basePrice, listing.currency), strong })}
      </p>

      <div className="overflow-hidden rounded-xl border">
        <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
          <PopoverTrigger
            render={
              <button
                type="button"
                className="grid w-full grid-cols-2 text-left outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
              />
            }
          >
            <span className="flex flex-col border-r px-3 py-2">
              <span className="text-[0.7rem] font-semibold uppercase">{t("checkIn")}</span>
              <span className={cn("text-sm", !shown.checkIn && "text-muted-foreground")}>{day(shown.checkIn)}</span>
            </span>
            <span className="flex flex-col px-3 py-2">
              <span className="text-[0.7rem] font-semibold uppercase">{t("checkOut")}</span>
              <span className={cn("text-sm", !shown.checkOut && "text-muted-foreground")}>{day(shown.checkOut)}</span>
            </span>
          </PopoverTrigger>
          <PopoverContent align="end" sideOffset={8} className="w-[min(44rem,calc(100vw-1rem))] rounded-3xl p-5">
            {availability?.error !== undefined ? (
              <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
                <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {t("availabilityFailed")}
              </p>
            ) : (
              <StayCalendar
                value={shown}
                onChange={changeDates}
                rules={rules}
                lastMonth={monthOf(windowEnd)}
                loading={days === undefined}
              />
            )}
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">
                {listing.minNights > 1 && t("minNights", { count: listing.minNights })}
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  disabled={!shown.checkIn}
                  onClick={() => changeDates({ checkIn: null, checkOut: null })}
                >
                  {t("clearDates")}
                </Button>
                <Button type="button" onClick={() => setCalendarOpen(false)}>
                  {t("close")}
                </Button>
              </div>
            </div>
          </PopoverContent>
        </Popover>
        <div className="border-t px-3">
          <Stepper
            label={t("guests")}
            description={t("maxGuests", { count: listing.maxGuests })}
            value={guests}
            min={1}
            max={listing.maxGuests}
            onChange={changeGuests}
          />
        </div>
      </div>

      <Button size="lg" className="h-12 w-full text-base" disabled>
        {t("book")}
      </Button>
      <p className="text-center text-sm text-muted-foreground">{t("comingSoon")}</p>

      {!quoteKey ? (
        <p className="text-sm text-muted-foreground">{t("pickDates")}</p>
      ) : currentQuote === null ? (
        <div className="flex flex-col gap-2" aria-hidden="true">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      ) : !quoted ? (
        <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {errorMessage(currentQuote.error)}
        </p>
      ) : (
        <dl className="flex flex-col gap-2 text-sm">
          {groupRates(quoted.nightlyRates).map((group, index) => (
            <div key={index} className="flex justify-between gap-4">
              <dt>{t("nightsLine", { price: price(group.price, listing.currency), count: group.nights })}</dt>
              <dd className="tabular-nums">{price(group.price * group.nights, listing.currency)}</dd>
            </div>
          ))}
          {quoted.discount && (
            <div className="flex justify-between gap-4 text-emerald-700 dark:text-emerald-400">
              <dt>
                {t(`discount.${quoted.discount.type}`, { percent: quoted.discount.percent })}
              </dt>
              <dd className="tabular-nums">−{price(quoted.discount.amount, listing.currency)}</dd>
            </div>
          )}
          <Separator className="my-2" />
          <div className="flex justify-between gap-4 text-base font-semibold">
            <dt>{t("total", { nights: daysBetween(quoted.checkIn, quoted.checkOut) })}</dt>
            <dd className="tabular-nums">{price(quoted.total, listing.currency)}</dd>
          </div>
          <p className="text-xs text-muted-foreground">{t("noFees")}</p>
        </dl>
      )}

      {offers.length > 0 && (
        <ul className="flex flex-col gap-1 rounded-xl bg-accent/60 p-3 text-sm text-accent-foreground">
          {offers.map((offer) => (
            <li key={String(offer)}>{offer}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
