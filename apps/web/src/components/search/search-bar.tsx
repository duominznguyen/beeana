"use client";

import { LISTING_MAX_GUESTS, todayInVietnam, type GeoBounds } from "@beeana/shared";
import { SearchIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { StayCalendar } from "@/components/calendar/stay-calendar";
import { Stepper } from "@/components/forms/stepper";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useRouter } from "@/i18n/navigation";
import { dayToDate } from "@/lib/calendar/month";
import type { StayDates } from "@/lib/calendar/stay-range";
import { foldVietnamese } from "@/lib/search/destinations";
import { EMPTY_SEARCH, serializeSearchState } from "@/lib/search/params";
import { cn } from "@/lib/utils";
import { DestinationField, useDestinationOptions } from "./destination-field";

/** Phần tìm kiếm mà thanh tìm kiếm điều khiển; bộ lọc nằm ở trang kết quả */
export interface SearchBarValue {
  place: string | null;
  bbox: GeoBounds | null;
  checkIn: string | null;
  checkOut: string | null;
  guests: number | null;
}

interface SearchBarProps {
  defaultValue?: SearchBarValue;
  /** Không truyền thì chuyển sang trang /search */
  onSearch?: (value: SearchBarValue) => void;
  /** Bản gọn cho đầu trang kết quả */
  compact?: boolean;
}

const EMPTY: SearchBarValue = { place: null, bbox: null, checkIn: null, checkOut: null, guests: null };

/** Thanh tìm kiếm: điểm đến, ngày nhận/trả phòng, số khách */
export function SearchBar({ defaultValue = EMPTY, onSearch, compact = false }: SearchBarProps) {
  const t = useTranslations("SearchBar");
  const format = useFormatter();
  const router = useRouter();
  const [input, setInput] = useState(() => defaultValue.place ?? (defaultValue.bbox ? t("mapArea") : ""));
  const [area, setArea] = useState({ place: defaultValue.place, bbox: defaultValue.bbox });
  const [dates, setDates] = useState<StayDates>({ checkIn: defaultValue.checkIn, checkOut: defaultValue.checkOut });
  const [guests, setGuests] = useState(defaultValue.guests ?? 0);
  const [datesOpen, setDatesOpen] = useState(false);
  const { options, failed } = useDestinationOptions(area.bbox ? "" : input);

  const day = (value: string) => format.dateTime(dayToDate(value), { day: "numeric", month: "short", timeZone: "UTC" });
  const datesLabel =
    dates.checkIn && dates.checkOut
      ? t("dateRange", { checkIn: day(dates.checkIn), checkOut: day(dates.checkOut) })
      : dates.checkIn
        ? t("checkInOnly", { checkIn: day(dates.checkIn) })
        : t("addDates");

  /** Khu vực sẽ tìm: lựa chọn đã chọn, không thì lựa chọn khớp nhất với chữ đã gõ, không có thì cả nước */
  function resolveArea() {
    if (area.bbox || input.trim() === "") {
      return area.bbox ? area : { place: null, bbox: null };
    }
    const typed = foldVietnamese(input);
    const best = options.find((option) => foldVietnamese(option.name) === typed) ?? options[0];
    return best ? { place: best.name, bbox: best.bounds } : { place: null, bbox: null };
  }

  function submit() {
    const complete = dates.checkIn !== null && dates.checkOut !== null;
    const value: SearchBarValue = {
      ...resolveArea(),
      checkIn: complete ? dates.checkIn : null,
      checkOut: complete ? dates.checkOut : null,
      guests: guests > 0 ? guests : null,
    };
    if (onSearch) {
      onSearch(value);
    } else {
      const query = serializeSearchState({ ...EMPTY_SEARCH, ...value });
      router.push(query ? `/search?${query}` : "/search");
    }
  }

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className={cn(
        "flex w-full flex-col gap-1 rounded-3xl border bg-background p-2 text-left shadow-sm md:flex-row md:items-center md:gap-0 md:rounded-full",
        compact ? "max-w-3xl" : "max-w-4xl shadow-md",
      )}
    >
      <DestinationField
        className="min-w-0 rounded-2xl px-4 py-2 md:flex-[1.4] md:rounded-full"
        input={input}
        onInputChange={(value) => {
          setInput(value);
          setArea({ place: null, bbox: null });
        }}
        onChoose={(option) => {
          setInput(option.name);
          setArea({ place: option.name, bbox: option.bounds });
        }}
        options={options}
        failed={failed}
      />
      <Divider />
      <Popover open={datesOpen} onOpenChange={setDatesOpen}>
        <PopoverTrigger
          render={
            <button
              type="button"
              className="flex min-w-0 flex-col rounded-2xl px-4 py-2 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 md:flex-1 md:rounded-full"
            />
          }
        >
          <span className="text-xs font-semibold">{t("dates")}</span>
          <span className={cn("truncate text-sm", !dates.checkIn && "text-muted-foreground")}>{datesLabel}</span>
        </PopoverTrigger>
        <PopoverContent align="center" sideOffset={12} className="w-[min(44rem,calc(100vw-1rem))] rounded-3xl p-5">
          <DatesCalendar
            value={dates}
            onChange={(next) => {
              setDates(next);
              if (next.checkIn && next.checkOut) {
                setDatesOpen(false);
              }
            }}
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={!dates.checkIn}
              onClick={() => setDates({ checkIn: null, checkOut: null })}
            >
              {t("clearDates")}
            </Button>
            <Button type="button" onClick={() => setDatesOpen(false)}>
              {t("done")}
            </Button>
          </div>
        </PopoverContent>
      </Popover>
      <Divider />
      <div className="flex items-center gap-2 md:flex-1">
        <Popover>
          <PopoverTrigger
            render={
              <button
                type="button"
                className="flex min-w-0 flex-1 flex-col rounded-2xl px-4 py-2 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 md:rounded-full"
              />
            }
          >
            <span className="text-xs font-semibold">{t("guests")}</span>
            <span className={cn("truncate text-sm", guests === 0 && "text-muted-foreground")}>
              {guests > 0 ? t("guestCount", { count: guests }) : t("addGuests")}
            </span>
          </PopoverTrigger>
          <PopoverContent align="end" sideOffset={12} className="w-80 rounded-3xl p-5">
            <Stepper
              label={t("guests")}
              description={t("guestsHint")}
              value={guests}
              min={0}
              max={LISTING_MAX_GUESTS}
              onChange={setGuests}
            />
          </PopoverContent>
        </Popover>
        <Button type="submit" size="lg" className="h-12 shrink-0 rounded-full px-4 md:size-12 md:px-0">
          <SearchIcon className="size-5" aria-hidden="true" />
          <span className="md:sr-only">{t("search")}</span>
        </Button>
      </div>
    </form>
  );
}

/** Chỉ render khi popover mở, nên trang chủ vẫn dựng sẵn được (không đọc giờ hiện tại lúc prerender) */
function DatesCalendar(props: { value: StayDates; onChange: (value: StayDates) => void }) {
  return <StayCalendar {...props} rules={{ today: todayInVietnam() }} />;
}

function Divider() {
  return <span className="hidden h-8 w-px shrink-0 bg-border md:block" aria-hidden="true" />;
}
