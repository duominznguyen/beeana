"use client";

import {
  CANCELLATION_POLICIES,
  LISTING_MAX_BATHROOMS,
  LISTING_MAX_ROOMS,
  LISTING_PRICE_MAX,
  ROOM_TYPES,
  SEARCH_AMENITIES_MAX,
  type AmenityGroupDto,
  type CancellationPolicies,
  type PublicSettings,
} from "@beeana/shared";
import { SlidersHorizontalIcon } from "lucide-react";
import { DynamicIcon, type IconName } from "lucide-react/dynamic";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useState, type ReactNode } from "react";
import { Stepper } from "@/components/forms/stepper";
import { CancellationRuleText } from "@/components/listing/cancellation-rule-text";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { apiFetch } from "@/lib/api/client";
import { localized } from "@/lib/listings/localized";
import { EMPTY_FILTERS, countFilters, type SearchFilters } from "@/lib/search/params";
import { cn } from "@/lib/utils";

/** Danh sách tiện nghi ít khi đổi: tải một lần cho cả phiên, lỗi thì lần mở sau tải lại */
let amenitiesRequest: Promise<AmenityGroupDto[]> | null = null;
function loadAmenities() {
  amenitiesRequest ??= apiFetch<AmenityGroupDto[]>("/amenities").catch((error: unknown) => {
    amenitiesRequest = null;
    throw error;
  });
  return amenitiesRequest;
}

/** Quy tắc hủy hiện hành (A6) để mô tả từng chính sách; cũng tải một lần cho cả phiên */
let settingsRequest: Promise<PublicSettings> | null = null;
function loadSettings() {
  settingsRequest ??= apiFetch<PublicSettings>("/settings/public").catch((error: unknown) => {
    settingsRequest = null;
    throw error;
  });
  return settingsRequest;
}

interface FiltersDialogProps {
  value: SearchFilters;
  onApply: (filters: SearchFilters) => void;
  /** Đang tìm kèm ngày: giá lọc theo giá trung bình mỗi đêm sau giảm giá */
  withDates: boolean;
}

/** Nút "Bộ lọc" và dialog chọn bộ lọc; chỉ áp dụng khi bấm "Hiện kết quả" */
export function FiltersDialog({ value, onApply, withDates }: FiltersDialogProps) {
  const t = useTranslations("SearchFilters");
  const [open, setOpen] = useState(false);
  const active = countFilters(value);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" className="h-10 shrink-0 rounded-full px-4" />}>
        <SlidersHorizontalIcon aria-hidden="true" />
        {t("open")}
        {active > 0 && (
          <span className="flex size-5 items-center justify-center rounded-full bg-foreground text-xs text-background">
            <span className="sr-only">{t("activeCount", { count: active })}</span>
            <span aria-hidden="true">{active}</span>
          </span>
        )}
      </DialogTrigger>
      <DialogContent className="flex max-h-[min(90dvh,48rem)] flex-col gap-0 p-0 sm:max-w-2xl" closeLabel={t("close")}>
        {open && (
          <FiltersForm
            initial={value}
            withDates={withDates}
            onApply={(filters) => {
              setOpen(false);
              onApply(filters);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function FiltersForm({
  initial,
  withDates,
  onApply,
}: {
  initial: SearchFilters;
  withDates: boolean;
  onApply: (filters: SearchFilters) => void;
}) {
  const t = useTranslations("SearchFilters");
  const tListing = useTranslations("Listing");
  const locale = useLocale();
  const id = useId();
  const [draft, setDraft] = useState(initial);
  const [priceMin, setPriceMin] = useState(initial.priceMin?.toString() ?? "");
  const [priceMax, setPriceMax] = useState(initial.priceMax?.toString() ?? "");
  const [groups, setGroups] = useState<AmenityGroupDto[] | null>(null);
  const [amenitiesFailed, setAmenitiesFailed] = useState(false);
  const [policies, setPolicies] = useState<CancellationPolicies | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadAmenities()
      .then((loaded) => !cancelled && setGroups(loaded))
      .catch(() => !cancelled && setAmenitiesFailed(true));
    // Không tải được thì chỉ thiếu phần mô tả, bộ lọc vẫn dùng được
    loadSettings()
      .then((settings) => !cancelled && setPolicies(settings.cancellationPolicies))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const update = (change: Partial<SearchFilters>) => setDraft((current) => ({ ...current, ...change }));
  const toggle = <T extends string>(list: T[], item: T) =>
    list.includes(item) ? list.filter((value) => value !== item) : [...list, item];

  /** Giá nhập tay: chỉ giữ chữ số, quá giới hạn thì kẹp lại */
  const parsePrice = (text: string) => {
    const digits = text.replace(/\D/g, "");
    return digits === "" ? null : Math.min(Number(digits), LISTING_PRICE_MAX);
  };
  const min = parsePrice(priceMin);
  const max = parsePrice(priceMax);
  const priceInvalid = min !== null && max !== null && max < min;

  function apply() {
    if (!priceInvalid) {
      onApply({ ...draft, priceMin: min, priceMax: max });
    }
  }

  const anyLabel = (value: number) => (value === 0 ? t("any") : value);

  return (
    <>
      <DialogHeader className="border-b px-6 py-4">
        <DialogTitle className="text-center">{t("title")}</DialogTitle>
        <DialogDescription className="sr-only">{t("description")}</DialogDescription>
      </DialogHeader>
      <div className="flex flex-1 flex-col gap-8 overflow-y-auto px-6 py-6">
        <Section title={t("price")} hint={withDates ? t("priceHintDates") : t("priceHint")}>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-min`}>{t("priceMin")}</Label>
              <Input
                id={`${id}-min`}
                inputMode="numeric"
                placeholder="0"
                value={priceMin}
                onChange={(event) => setPriceMin(event.target.value)}
                aria-describedby={priceInvalid ? `${id}-price-error` : undefined}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-max`}>{t("priceMax")}</Label>
              <Input
                id={`${id}-max`}
                inputMode="numeric"
                placeholder={t("noLimit")}
                value={priceMax}
                onChange={(event) => setPriceMax(event.target.value)}
                aria-invalid={priceInvalid}
                aria-describedby={priceInvalid ? `${id}-price-error` : undefined}
              />
            </div>
          </div>
          {priceInvalid && (
            <p id={`${id}-price-error`} role="alert" className="text-sm text-destructive">
              {t("priceInvalid")}
            </p>
          )}
        </Section>

        <Separator />
        <Section title={t("roomType")}>
          <div className="grid gap-3 sm:grid-cols-3">
            {ROOM_TYPES.map((roomType) => (
              <ToggleCard
                key={roomType}
                pressed={draft.roomTypes.includes(roomType)}
                onClick={() => update({ roomTypes: toggle(draft.roomTypes, roomType) })}
              >
                <span className="font-medium">{tListing(`roomType.${roomType}`)}</span>
                <span className="text-xs text-muted-foreground">{tListing(`roomTypeHint.${roomType}`)}</span>
              </ToggleCard>
            ))}
          </div>
        </Section>

        <Separator />
        <Section title={t("rooms")}>
          <div className="flex flex-col">
            <Stepper
              label={t("bedrooms")}
              value={draft.minBedrooms ?? 0}
              min={0}
              max={LISTING_MAX_ROOMS}
              onChange={(value) => update({ minBedrooms: value || null })}
              format={anyLabel}
            />
            <Stepper
              label={t("beds")}
              value={draft.minBeds ?? 0}
              min={0}
              max={LISTING_MAX_ROOMS}
              onChange={(value) => update({ minBeds: value || null })}
              format={anyLabel}
            />
            <Stepper
              label={t("bathrooms")}
              value={draft.minBathrooms ?? 0}
              min={0}
              max={LISTING_MAX_BATHROOMS}
              onChange={(value) => update({ minBathrooms: value || null })}
              format={anyLabel}
            />
          </div>
        </Section>

        <Separator />
        <Section
          title={t("amenities")}
          hint={draft.amenities.length >= SEARCH_AMENITIES_MAX ? t("amenitiesLimit", { max: SEARCH_AMENITIES_MAX }) : undefined}
        >
          {groups ? (
            <div className="flex flex-col gap-5">
              {groups.map((group) => (
                <fieldset key={group.key} className="flex flex-col gap-2">
                  <legend className="mb-2 text-sm font-medium text-muted-foreground">
                    {localized(group.name, locale)}
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {group.amenities.map((amenity) => {
                      const pressed = draft.amenities.includes(amenity.key);
                      return (
                        <button
                          key={amenity.key}
                          type="button"
                          aria-pressed={pressed}
                          disabled={!pressed && draft.amenities.length >= SEARCH_AMENITIES_MAX}
                          onClick={() => update({ amenities: toggle(draft.amenities, amenity.key) })}
                          className={cn(
                            "flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm outline-none transition-colors hover:border-foreground focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50",
                            pressed && "border-foreground bg-foreground text-background hover:border-foreground",
                          )}
                        >
                          {amenity.icon && (
                            <DynamicIcon name={amenity.icon as IconName} className="size-4" aria-hidden="true" />
                          )}
                          {localized(amenity.name, locale)}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              ))}
            </div>
          ) : amenitiesFailed ? (
            <p className="text-sm text-destructive">{t("amenitiesFailed")}</p>
          ) : (
            <div className="flex flex-wrap gap-2" aria-hidden="true">
              {Array.from({ length: 8 }, (_, index) => (
                <Skeleton key={index} className="h-8 w-24 rounded-full" />
              ))}
            </div>
          )}
        </Section>

        <Separator />
        <Section title={t("booking")}>
          <SwitchRow
            id={`${id}-instant`}
            label={t("instantBook")}
            hint={t("instantBookHint")}
            checked={draft.instantBook}
            onChange={(checked) => update({ instantBook: checked })}
          />
          <SwitchRow
            id={`${id}-superhost`}
            label={t("superhost")}
            hint={t("superhostHint")}
            checked={draft.superhost}
            onChange={(checked) => update({ superhost: checked })}
          />
        </Section>

        <Separator />
        <Section title={t("cancellation")}>
          <div className="flex flex-col gap-3">
            {CANCELLATION_POLICIES.map((policy) => (
              <div key={policy} className="flex items-start gap-3">
                <Checkbox
                  id={`${id}-${policy}`}
                  checked={draft.cancellationPolicies.includes(policy)}
                  onCheckedChange={() => update({ cancellationPolicies: toggle(draft.cancellationPolicies, policy) })}
                  className="mt-0.5"
                />
                <div className="flex flex-col gap-0.5">
                  <Label htmlFor={`${id}-${policy}`}>{tListing(`cancellation.${policy}`)}</Label>
                  {policies && (
                    <p className="text-sm text-muted-foreground">
                      <CancellationRuleText rule={policies[policy]} />
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Section>
      </div>
      <DialogFooter className="mx-0 mb-0 flex-row items-center justify-between rounded-b-xl px-6 py-4 sm:justify-between">
        <Button
          type="button"
          variant="ghost"
          className="underline underline-offset-4"
          onClick={() => {
            setDraft(EMPTY_FILTERS);
            setPriceMin("");
            setPriceMax("");
          }}
        >
          {t("clear")}
        </Button>
        <Button type="button" size="lg" className="px-5" onClick={apply} disabled={priceInvalid}>
          {t("apply")}
        </Button>
      </DialogFooter>
    </>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h3 className="text-lg font-semibold">{title}</h3>
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function ToggleCard({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "flex flex-col items-start gap-1 rounded-xl border p-3 text-left text-sm outline-none transition-colors hover:border-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
        pressed && "border-foreground bg-muted ring-1 ring-foreground",
      )}
    >
      {children}
    </button>
  );
}

function SwitchRow({
  id,
  label,
  hint,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-1">
      <div className="flex flex-col gap-0.5">
        <Label htmlFor={id}>{label}</Label>
        <p className="text-sm text-muted-foreground">{hint}</p>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
