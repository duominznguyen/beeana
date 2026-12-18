"use client";

import {
  calendarUpdateSchema,
  todayInVietnam,
  type CalendarDay,
  type CalendarUpdateInput,
  type ListingCalendar,
} from "@beeana/shared";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { FormError } from "@/components/forms/form-error";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { apiFetch } from "@/lib/api/client";
import { useJsonForm } from "@/lib/forms/use-json-form";
import { cn } from "@/lib/utils";

/** Ngày dạng "YYYY-MM-DD", tính theo UTC để không lệch múi giờ */
function isoDay(year: number, month: number, day: number) {
  return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
}

function daysInMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

function nightsBetween(from: string, to: string) {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
}

interface HostCalendarProps {
  listingId: string;
  currency: string;
}

/**
 * Lịch & giá theo ngày (H3): chọn một ngày hoặc một khoảng ngày rồi chặn/mở lại, hoặc đặt giá riêng.
 * Ngày đã có khách đặt không chặn được.
 */
export function HostCalendar({ listingId, currency }: HostCalendarProps) {
  const t = useTranslations("HostCalendar");
  const format = useFormatter();
  const today = todayInVietnam();
  const [month, setMonth] = useState(() => {
    const [year, monthNumber] = today.split("-").map(Number);
    return { year, month: monthNumber - 1 };
  });
  const [loaded, setLoaded] = useState<{ key: string; calendar: ListingCalendar } | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [version, setVersion] = useState(0);
  const [selection, setSelection] = useState<{ from: string; to: string } | null>(null);
  const [price, setPrice] = useState("");
  const [action, setAction] = useState<string | null>(null);

  const monthKey = `${month.year}-${month.month}-${version}`;
  const from = isoDay(month.year, month.month, 1);
  const to = isoDay(month.year, month.month, daysInMonth(month.year, month.month));
  const calendar = loaded?.key === monthKey ? loaded.calendar : null;

  useEffect(() => {
    let cancelled = false;
    apiFetch<ListingCalendar>(`/host/listings/${listingId}/calendar?from=${from}&to=${to}`)
      .then((result) => {
        if (!cancelled) {
          setLoaded({ key: monthKey, calendar: result });
          setLoadError(null);
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setLoadError(caught);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [listingId, from, to, monthKey]);

  const form = useJsonForm(calendarUpdateSchema, async (data: CalendarUpdateInput) => {
    await apiFetch(`/host/listings/${listingId}/calendar`, { method: "PUT", json: data });
    setVersion((value) => value + 1);
  });

  async function update(name: string, change: Pick<CalendarUpdateInput, "isBlocked" | "priceOverride">) {
    if (!selection) {
      return;
    }
    setAction(name);
    const ok = await form.run({ ...selection, ...change });
    setAction(null);
    if (ok) {
      setSelection(null);
      setPrice("");
    }
  }

  function select(date: string) {
    if (!selection || selection.from !== selection.to || date < selection.from) {
      setSelection({ from: date, to: date });
    } else {
      setSelection({ from: selection.from, to: date });
    }
  }

  function shiftMonth(delta: number) {
    setSelection(null);
    setMonth(({ year, month: current }) => {
      const next = new Date(Date.UTC(year, current + delta, 1));
      return { year: next.getUTCFullYear(), month: next.getUTCMonth() };
    });
  }

  const days = new Map<string, CalendarDay>(calendar?.days.map((day) => [day.date, day]) ?? []);
  const firstWeekday = (new Date(Date.UTC(month.year, month.month, 1)).getUTCDay() + 6) % 7;
  const cells = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth(month.year, month.month) }, (_, index) =>
      isoDay(month.year, month.month, index + 1),
    ),
  ];
  const isCurrentMonth = from <= today && today <= to;
  const money = (value: number, compact = false) =>
    format.number(value, compact ? { notation: "compact", maximumFractionDigits: 1 } : { style: "currency", currency });
  const weekdays = Array.from({ length: 7 }, (_, index) =>
    format.dateTime(new Date(Date.UTC(2024, 0, 1 + index)), { weekday: "short", timeZone: "UTC" }),
  );

  return (
    <div className="flex flex-col gap-8 lg:flex-row">
      <section className="flex flex-1 flex-col gap-4" aria-labelledby="calendar-month">
        <div className="flex items-center justify-between">
          <h2 id="calendar-month" className="text-xl font-semibold capitalize">
            {format.dateTime(new Date(Date.UTC(month.year, month.month, 1)), {
              month: "long",
              year: "numeric",
              timeZone: "UTC",
            })}
          </h2>
          <div className="flex gap-1">
            <Button
              variant="outline"
              size="icon"
              onClick={() => shiftMonth(-1)}
              disabled={isCurrentMonth}
              aria-label={t("previousMonth")}
            >
              <ChevronLeftIcon aria-hidden="true" />
            </Button>
            <Button variant="outline" size="icon" onClick={() => shiftMonth(1)} aria-label={t("nextMonth")}>
              <ChevronRightIcon aria-hidden="true" />
            </Button>
          </div>
        </div>
        <FormError error={loadError} />
        <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-muted-foreground">
          {weekdays.map((weekday) => (
            <div key={weekday} className="py-1">
              {weekday}
            </div>
          ))}
        </div>
        {calendar ? (
          <div className="grid grid-cols-7 gap-1">
            {cells.map((date, index) => {
              if (!date) {
                return <div key={`blank-${index}`} />;
              }
              const day = days.get(date);
              const past = date < today;
              const selected = selection !== null && date >= selection.from && date <= selection.to;
              const dayPrice = day?.priceOverride ?? calendar.basePrice;
              return (
                <button
                  key={date}
                  type="button"
                  disabled={past}
                  aria-pressed={selected}
                  aria-label={[
                    format.dateTime(new Date(`${date}T00:00:00Z`), { dateStyle: "full", timeZone: "UTC" }),
                    day?.booked ? t("booked") : day?.isBlocked ? t("blocked") : t("open"),
                    dayPrice !== null ? money(dayPrice) : null,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                  onClick={() => select(date)}
                  className={cn(
                    "flex aspect-square flex-col items-start justify-between rounded-lg border p-1.5 text-left text-sm transition-colors sm:p-2",
                    "hover:border-foreground/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                    past && "cursor-not-allowed opacity-40 hover:border-border",
                    day?.isBlocked && "bg-muted text-muted-foreground line-through",
                    day?.booked && "border-primary/40 bg-primary/10",
                    selected && "border-foreground bg-foreground text-background no-underline hover:border-foreground",
                    date === today && !selected && "border-foreground",
                  )}
                >
                  <span className="font-medium">{Number(date.slice(8))}</span>
                  {dayPrice !== null && (
                    <span
                      className={cn(
                        "hidden text-xs sm:block",
                        day?.priceOverride != null && !selected && "font-semibold text-primary",
                      )}
                    >
                      {money(dayPrice, true)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <Skeleton className="aspect-7/5 rounded-xl" />
        )}
        <ul className="flex flex-wrap gap-4 text-xs text-muted-foreground">
          <li className="flex items-center gap-1.5">
            <span className="size-3 rounded border" aria-hidden="true" />
            {t("open")}
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-3 rounded border bg-muted" aria-hidden="true" />
            {t("blocked")}
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-3 rounded border border-primary/40 bg-primary/10" aria-hidden="true" />
            {t("booked")}
          </li>
          <li className="flex items-center gap-1.5">
            <span className="font-semibold text-primary">123</span>
            {t("customPrice")}
          </li>
        </ul>
      </section>

      <aside className="flex flex-col gap-4 lg:w-80">
        <div className="flex flex-col gap-4 rounded-2xl border p-5">
          {selection ? (
            <>
              <div className="flex flex-col gap-1">
                <h2 className="font-semibold">
                  {selection.from === selection.to
                    ? format.dateTime(new Date(`${selection.from}T00:00:00Z`), { dateStyle: "medium", timeZone: "UTC" })
                    : format.dateTimeRange(
                        new Date(`${selection.from}T00:00:00Z`),
                        new Date(`${selection.to}T00:00:00Z`),
                        { dateStyle: "medium", timeZone: "UTC" },
                      )}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {t("selectedDays", { count: nightsBetween(selection.from, selection.to) })}
                </p>
              </div>
              <FormError error={form.error} />
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" disabled={form.pending} onClick={() => update("block", { isBlocked: true })}>
                  {action === "block" && <Spinner data-icon="inline-start" aria-hidden="true" />}
                  {t("block")}
                </Button>
                <Button variant="outline" disabled={form.pending} onClick={() => update("open", { isBlocked: false })}>
                  {action === "open" && <Spinner data-icon="inline-start" aria-hidden="true" />}
                  {t("unblock")}
                </Button>
              </div>
              <TextField
                name="priceOverride"
                label={t("price")}
                inputMode="numeric"
                value={price}
                placeholder={calendar?.basePrice ? String(calendar.basePrice) : undefined}
                onChange={(event) => setPrice(event.target.value)}
                error={form.fieldErrors.priceOverride}
              />
              <div className="grid grid-cols-2 gap-2">
                <Button
                  disabled={form.pending || price.trim() === ""}
                  onClick={() => update("price", { priceOverride: Number(price.replace(/[.,\s]/g, "")) })}
                >
                  {action === "price" && <Spinner data-icon="inline-start" aria-hidden="true" />}
                  {t("setPrice")}
                </Button>
                <Button variant="ghost" disabled={form.pending} onClick={() => update("reset", { priceOverride: null })}>
                  {action === "reset" && <Spinner data-icon="inline-start" aria-hidden="true" />}
                  {t("resetPrice")}
                </Button>
              </div>
              <Button variant="link" className="w-fit px-0" onClick={() => setSelection(null)}>
                {t("clearSelection")}
              </Button>
            </>
          ) : (
            <>
              <h2 className="font-semibold">{t("howTo")}</h2>
              <p className="text-sm text-muted-foreground">{t("howToHint")}</p>
            </>
          )}
        </div>
        {calendar && (
          <dl className="grid grid-cols-2 gap-4 rounded-2xl border p-5 text-sm">
            <div>
              <dt className="text-muted-foreground">{t("basePrice")}</dt>
              <dd className="font-medium">{calendar.basePrice !== null ? money(calendar.basePrice) : "—"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t("stay")}</dt>
              <dd className="font-medium">{t("nights", { min: calendar.minNights, max: calendar.maxNights })}</dd>
            </div>
          </dl>
        )}
      </aside>
    </div>
  );
}
