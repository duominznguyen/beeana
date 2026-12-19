"use client";

import { addDays, daysBetween } from "@beeana/shared";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  addMonths,
  dayToDate,
  firstDayOf,
  lastDayOf,
  monthCells,
  monthOf,
  weekdayDates,
  type YearMonth,
} from "@/lib/calendar/month";
import { canCheckIn, canCheckOut, inRange, pickDate, type StayDates, type StayRules } from "@/lib/calendar/stay-range";
import { cn } from "@/lib/utils";

interface StayCalendarProps {
  value: StayDates;
  onChange: (value: StayDates) => void;
  rules: StayRules;
  /** Số tháng hiện cạnh nhau */
  months?: 1 | 2;
  /** Xem tới tháng này là hết (mặc định 12 tháng kể từ tháng này) */
  lastMonth?: YearMonth;
  /** Tháng đầu tiên đang hiện đổi (để tải lịch trống của các tháng đó) */
  onMonthChange?: (first: YearMonth) => void;
  /** Đang tải lịch trống: làm mờ các ngày */
  loading?: boolean;
}

const compare = (a: YearMonth, b: YearMonth) => a.year * 12 + a.month - (b.year * 12 + b.month);

/**
 * Lịch chọn ngày nhận và trả phòng. Bấm lần đầu chọn ngày nhận phòng, lần sau chọn ngày trả phòng.
 * Di chuyển bằng phím mũi tên (một ô nhận focus, các ô khác bỏ qua khi Tab).
 */
export function StayCalendar({
  value,
  onChange,
  rules,
  months = 2,
  lastMonth,
  onMonthChange,
  loading = false,
}: StayCalendarProps) {
  const t = useTranslations("StayCalendar");
  const format = useFormatter();
  const firstMonth = monthOf(rules.today);
  const maxMonth = lastMonth ?? addMonths(firstMonth, 12);
  const [start, setStart] = useState<YearMonth>(() => {
    const opened = value.checkIn ? monthOf(value.checkIn) : firstMonth;
    return compare(opened, firstMonth) < 0 ? firstMonth : opened;
  });
  const [focusDay, setFocusDay] = useState<string>(() => value.checkIn ?? rules.today);
  const [hovered, setHovered] = useState<string | null>(null);
  const focusPending = useRef(false);
  const gridRef = useRef<HTMLDivElement>(null);

  const visible = Array.from({ length: months }, (_, index) => addMonths(start, index));
  const visibleFrom = firstDayOf(visible[0]);
  const visibleTo = lastDayOf(visible.at(-1)!);
  const choosingCheckOut = value.checkIn !== null && value.checkOut === null;

  useEffect(() => {
    if (focusPending.current) {
      focusPending.current = false;
      gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${focusDay}"]`)?.focus();
    }
  }, [focusDay, start]);

  function showMonth(next: YearMonth) {
    setStart(next);
    onMonthChange?.(next);
  }

  function shift(delta: number) {
    const next = addMonths(start, delta);
    showMonth(next);
    setFocusDay(firstDayOf(next) < rules.today ? rules.today : firstDayOf(next));
  }

  /** Ô có bấm được không và bấm vào thì có nghĩa gì */
  function role(day: string): "checkIn" | "checkOut" | null {
    if (choosingCheckOut && day > value.checkIn! && canCheckOut(value.checkIn!, day, rules)) {
      return "checkOut";
    }
    return canCheckIn(day, rules) ? "checkIn" : null;
  }

  function moveFocus(day: string) {
    const target = monthOf(day);
    if (day < rules.today || compare(target, maxMonth) > 0) {
      return;
    }
    if (day < visibleFrom) {
      showMonth(target);
    } else if (day > visibleTo) {
      showMonth(addMonths(target, -(months - 1)));
    }
    focusPending.current = true;
    setFocusDay(day);
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, day: string) {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
    if (step !== undefined) {
      event.preventDefault();
      moveFocus(addDays(day, step));
    }
  }

  const preview: StayDates =
    choosingCheckOut && hovered && role(hovered) === "checkOut" ? { checkIn: value.checkIn, checkOut: hovered } : value;
  const weekdays = weekdayDates();
  const focusable = focusDay >= visibleFrom && focusDay <= visibleTo ? focusDay : null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="rounded-full"
          onClick={() => shift(-1)}
          disabled={compare(start, firstMonth) <= 0}
          aria-label={t("previousMonth")}
        >
          <ChevronLeftIcon aria-hidden="true" />
        </Button>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {choosingCheckOut ? t("pickCheckOut") : t("pickCheckIn")}
        </p>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="rounded-full"
          onClick={() => shift(1)}
          disabled={compare(addMonths(start, months - 1), maxMonth) >= 0}
          aria-label={t("nextMonth")}
        >
          <ChevronRightIcon aria-hidden="true" />
        </Button>
      </div>
      <div
        ref={gridRef}
        className={cn("grid gap-6", months === 2 && "sm:grid-cols-2", loading && "opacity-60")}
        aria-busy={loading}
        onMouseLeave={() => setHovered(null)}
      >
        {visible.map((month, monthIndex) => {
          const title = format.dateTime(dayToDate(firstDayOf(month)), {
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          });
          return (
            <table
              key={`${month.year}-${month.month}`}
              className={cn("w-full border-collapse", monthIndex > 0 && "hidden sm:table")}
            >
              <caption className="pb-2 text-center font-semibold first-letter:uppercase">{title}</caption>
              <thead>
                <tr>
                  {weekdays.map((date) => (
                    <th
                      key={date.toISOString()}
                      scope="col"
                      abbr={format.dateTime(date, { weekday: "long", timeZone: "UTC" })}
                      className="pb-1 text-xs font-medium text-muted-foreground"
                    >
                      {format.dateTime(date, { weekday: "narrow", timeZone: "UTC" })}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {chunk(monthCells(month), 7).map((week, weekIndex) => (
                  <tr key={weekIndex}>
                    {week.map((day, dayIndex) =>
                      day ? (
                        <td key={day} className="p-0">
                          <DayButton
                            day={day}
                            label={format.dateTime(dayToDate(day), { dateStyle: "full", timeZone: "UTC" })}
                            action={role(day)}
                            value={value}
                            preview={preview}
                            available={rules.isAvailable?.(day) ?? true}
                            focusable={focusable === day || (focusable === null && day === visibleFrom)}
                            onPick={() => {
                              setFocusDay(day);
                              onChange(pickDate(value, day, rules));
                            }}
                            onHover={() => setHovered(day)}
                            onKeyDown={(event) => onKeyDown(event, day)}
                          />
                        </td>
                      ) : (
                        <td key={`empty-${dayIndex}`} />
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          );
        })}
      </div>
      {value.checkIn && value.checkOut && (
        <p className="text-sm text-muted-foreground">
          {t("nights", { count: daysBetween(value.checkIn, value.checkOut) })}
        </p>
      )}
    </div>
  );
}

function chunk<T>(items: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, index * size + size),
  );
}

interface DayButtonProps {
  day: string;
  label: string;
  action: "checkIn" | "checkOut" | null;
  value: StayDates;
  preview: StayDates;
  available: boolean;
  focusable: boolean;
  onPick: () => void;
  onHover: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
}

function DayButton({ day, label, action, value, preview, available, focusable, onPick, onHover, onKeyDown }: DayButtonProps) {
  const t = useTranslations("StayCalendar");
  const isCheckIn = day === value.checkIn;
  const isCheckOut = day === value.checkOut;
  const rangeStart = isCheckIn && preview.checkOut !== null;
  const rangeEnd = day === preview.checkOut;
  const between = inRange(day, preview) && !rangeStart && !rangeEnd;
  const notes = [
    isCheckIn && t("checkInDay"),
    isCheckOut && t("checkOutDay"),
    action === null && t("unavailable"),
    action === "checkOut" && !available && t("checkOutOnly"),
  ].filter(Boolean);

  return (
    <button
      type="button"
      data-day={day}
      tabIndex={focusable ? 0 : -1}
      aria-label={[label, ...notes].join(", ")}
      aria-pressed={isCheckIn || isCheckOut}
      aria-disabled={action === null}
      onClick={() => action !== null && onPick()}
      onMouseEnter={onHover}
      onKeyDown={onKeyDown}
      className={cn(
        "group flex aspect-square w-full items-center justify-center rounded-full text-sm tabular-nums outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        between && "rounded-none bg-muted",
        rangeStart && "rounded-none rounded-l-full bg-muted",
        rangeEnd && "rounded-none rounded-r-full bg-muted",
        action === null && "cursor-not-allowed text-muted-foreground/50 line-through",
      )}
    >
      <span
        className={cn(
          "flex size-full items-center justify-center rounded-full",
          action !== null && "group-hover:ring-1 group-hover:ring-foreground",
          (isCheckIn || isCheckOut) && "bg-foreground font-semibold text-background",
          rangeEnd && !isCheckOut && "ring-1 ring-foreground",
        )}
      >
        {Number(day.slice(8))}
      </span>
    </button>
  );
}
