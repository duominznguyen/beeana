"use client";

import {
  PROPERTY_TYPES,
  ROOM_TYPES,
  listingTypeSchema,
  type ListingDetail,
  type PropertyType,
  type RoomType,
} from "@beeana/shared";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { useValidationMessage } from "@/lib/forms/messages";
import { PROPERTY_TYPE_ICONS } from "../property-type-icon";
import { FieldMessage, StepForm } from "./step-form";
import { useStepSave } from "./use-step-save";

export function TypeStep({ listing }: { listing: ListingDetail }) {
  const t = useTranslations("Wizard.type");
  const tl = useTranslations("Listing");
  const message = useValidationMessage();
  const [propertyType, setPropertyType] = useState<PropertyType | null>(listing.propertyType);
  const [roomType, setRoomType] = useState<RoomType | null>(listing.roomType);
  const form = useStepSave(listing.id, "type", listingTypeSchema);

  return (
    <StepForm
      listing={listing}
      step="type"
      title={t("title")}
      description={t("description")}
      // Chưa chọn thì để schema báo lỗi "required"
      onSave={() => form.run({ propertyType: propertyType as PropertyType, roomType: roomType as RoomType })}
      pending={form.pending}
      error={form.error}
    >
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-lg font-semibold">{t("propertyType")}</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {PROPERTY_TYPES.map((type) => {
            const Icon = PROPERTY_TYPE_ICONS[type];
            const selected = propertyType === type;
            return (
              <button
                key={type}
                type="button"
                aria-pressed={selected}
                onClick={() => setPropertyType(type)}
                className={cn(
                  "flex flex-col items-start gap-3 rounded-xl border p-4 text-left transition-colors hover:border-foreground/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                  selected && "border-foreground bg-muted",
                )}
              >
                <Icon className="size-7" aria-hidden="true" />
                <span className="font-medium">{tl(`propertyType.${type}`)}</span>
              </button>
            );
          })}
        </div>
        <FieldMessage message={message(form.fieldErrors.propertyType)} />
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-lg font-semibold">{t("roomType")}</legend>
        <div className="flex flex-col gap-3">
          {ROOM_TYPES.map((type) => {
            const selected = roomType === type;
            return (
              <button
                key={type}
                type="button"
                aria-pressed={selected}
                onClick={() => setRoomType(type)}
                className={cn(
                  "flex flex-col gap-1 rounded-xl border p-4 text-left transition-colors hover:border-foreground/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                  selected && "border-foreground bg-muted",
                )}
              >
                <span className="font-medium">{tl(`roomType.${type}`)}</span>
                <span className="text-sm text-muted-foreground">{tl(`roomTypeHint.${type}`)}</span>
              </button>
            );
          })}
        </div>
        <FieldMessage message={message(form.fieldErrors.roomType)} />
      </fieldset>
    </StepForm>
  );
}
