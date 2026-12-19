"use client";

import type { GeoBounds } from "@beeana/shared";
import { MapPinIcon, SearchIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { useListboxKeys } from "@/lib/forms/use-listbox-keys";
import { matchDestinations, suggestionBounds } from "@/lib/search/destinations";
import { usePlaceSuggestions } from "@/lib/search/use-place-suggestions";
import { cn } from "@/lib/utils";

/** Một lựa chọn trong danh sách điểm đến */
export interface DestinationOption {
  key: string;
  name: string;
  context: string;
  bounds: GeoBounds;
  popular: boolean;
}

/** Số điểm đến phổ biến hiện kèm gợi ý khi đã gõ chữ */
const POPULAR_WHEN_TYPING = 3;

/** Các lựa chọn cho chữ đang gõ: điểm đến phổ biến khớp chữ trước, rồi tới gợi ý địa danh */
export function useDestinationOptions(input: string) {
  const { query, suggestions, failed } = usePlaceSuggestions(input);
  const popular = matchDestinations(query).slice(0, query === "" ? undefined : POPULAR_WHEN_TYPING);
  const options: DestinationOption[] = [
    ...popular.map((destination) => ({ key: `popular:${destination.name}`, ...destination, popular: true })),
    ...suggestions.map((suggestion) => ({
      key: suggestion.id,
      name: suggestion.name,
      context: suggestion.context,
      bounds: suggestionBounds(suggestion),
      popular: false,
    })),
  ];
  return { options, failed };
}

interface DestinationFieldProps {
  input: string;
  onInputChange: (value: string) => void;
  onChoose: (option: DestinationOption) => void;
  options: DestinationOption[];
  failed: boolean;
  className?: string;
}

/** Ô "Địa điểm": gõ tên nơi muốn đến, chọn từ điểm đến phổ biến hoặc gợi ý địa danh */
export function DestinationField({ input, onInputChange, onChoose, options, failed, className }: DestinationFieldProps) {
  const t = useTranslations("SearchBar");
  const inputId = useId();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const visible = open ? options : [];
  const { active, onKeyDown } = useListboxKeys({
    items: visible,
    keyOf: (option) => option.key,
    onChoose: choose,
    onClose: () => setOpen(false),
  });

  function choose(option: DestinationOption) {
    setOpen(false);
    onChoose(option);
  }

  const firstSuggestion = visible.findIndex((option) => !option.popular);

  return (
    <div className={cn("relative flex flex-col", className)}>
      <label htmlFor={inputId} className="text-xs font-semibold">
        {t("destination")}
      </label>
      <input
        id={inputId}
        role="combobox"
        aria-expanded={visible.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        enterKeyHint="search"
        className="w-full truncate bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        placeholder={t("destinationPlaceholder")}
        value={input}
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          onInputChange(event.target.value);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
      />
      <ul
        id={listId}
        role="listbox"
        aria-label={t("destination")}
        className={cn(
          "absolute top-full left-0 z-50 mt-4 max-h-96 w-[min(24rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border bg-popover p-2 text-popover-foreground shadow-lg",
          visible.length === 0 && "hidden",
        )}
      >
        {visible.map((option, index) => (
          <li
            key={option.key}
            id={`${listId}-${index}`}
            role="option"
            aria-selected={index === active}
            onMouseDown={(event) => {
              // Giữ focus trong ô nhập để không đóng danh sách trước khi chọn
              event.preventDefault();
              choose(option);
            }}
            className={cn(
              "flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm hover:bg-muted",
              index === active && "bg-muted",
              index === firstSuggestion && index > 0 && "mt-2",
            )}
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
              {option.popular ? (
                <MapPinIcon className="size-5" aria-hidden="true" />
              ) : (
                <SearchIcon className="size-4" aria-hidden="true" />
              )}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="truncate font-medium">{option.name}</span>
              {option.context && <span className="truncate text-muted-foreground">{option.context}</span>}
            </span>
          </li>
        ))}
      </ul>
      {failed && open && (
        <p className="sr-only" role="status">
          {t("suggestionsFailed")}
        </p>
      )}
    </div>
  );
}
