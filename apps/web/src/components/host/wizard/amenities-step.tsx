"use client";

import { listingAmenitiesSchema, type AmenityGroupDto, type ListingDetail } from "@beeana/shared";
import { CheckIcon } from "lucide-react";
import { DynamicIcon, type IconName } from "lucide-react/dynamic";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { localized } from "@/lib/listings/localized";
import { cn } from "@/lib/utils";
import { StepForm } from "./step-form";
import { useStepSave } from "./use-step-save";

export function AmenitiesStep({ listing, groups }: { listing: ListingDetail; groups: AmenityGroupDto[] }) {
  const t = useTranslations("Wizard.amenities");
  const locale = useLocale();
  const [selected, setSelected] = useState(() => new Set(listing.amenityIds));
  const form = useStepSave(listing.id, "amenities", listingAmenitiesSchema);

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });
  }

  return (
    <StepForm
      listing={listing}
      step="amenities"
      title={t("title")}
      description={t("description")}
      onSave={() => form.run({ amenityIds: [...selected] })}
      pending={form.pending}
      error={form.error}
    >
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {t("selected", { count: selected.size })}
      </p>
      {groups.map((group) => (
        <fieldset key={group.key} className="flex flex-col gap-3">
          <legend className="mb-3 text-lg font-semibold">{localized(group.name, locale)}</legend>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {group.amenities.map((amenity) => {
              const on = selected.has(amenity.id);
              return (
                <button
                  key={amenity.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(amenity.id)}
                  className={cn(
                    "relative flex flex-col items-start gap-3 rounded-xl border p-4 text-left transition-colors hover:border-foreground/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                    on && "border-foreground bg-muted",
                  )}
                >
                  {amenity.icon ? (
                    <DynamicIcon name={amenity.icon as IconName} className="size-6" aria-hidden="true" />
                  ) : (
                    <span className="size-6" />
                  )}
                  <span className="text-sm font-medium">{localized(amenity.name, locale)}</span>
                  {on && <CheckIcon className="absolute top-3 right-3 size-4" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
    </StepForm>
  );
}
