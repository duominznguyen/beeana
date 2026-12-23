"use client";

import { LISTING_MAX_NIGHTS, listingBookingSchema, type ListingDetail } from "@beeana/shared";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { TextField } from "@/components/forms/text-field";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { StepForm } from "./step-form";
import { useStepSave } from "./use-step-save";

function toInt(value: string): number {
  return value.trim() === "" ? Number.NaN : Number(value);
}

/** `requestResponseHours`: hạn host trả lời yêu cầu đặt hiện hành (A6) */
export function BookingStep({
  listing,
  requestResponseHours,
}: {
  listing: ListingDetail;
  requestResponseHours: number;
}) {
  const t = useTranslations("Wizard.booking");
  const [instantBook, setInstantBook] = useState(listing.instantBook);
  const [goodTrackRecord, setGoodTrackRecord] = useState(listing.instantBookRequiresGoodTrackRecord);
  const [minNights, setMinNights] = useState(String(listing.minNights));
  const [maxNights, setMaxNights] = useState(String(listing.maxNights));
  const form = useStepSave(listing.id, "booking", listingBookingSchema);

  return (
    <StepForm
      listing={listing}
      step="booking"
      title={t("title")}
      description={t("description")}
      onSave={() =>
        form.run({
          instantBook,
          instantBookRequiresGoodTrackRecord: instantBook && goodTrackRecord,
          minNights: toInt(minNights),
          maxNights: toInt(maxNights),
        })
      }
      pending={form.pending}
      error={form.error}
    >
      <RadioGroup
        value={instantBook ? "instant" : "request"}
        onValueChange={(value) => setInstantBook(value === "instant")}
        aria-label={t("mode")}
        className="gap-3"
      >
        {(["instant", "request"] as const).map((mode) => (
          <Label
            key={mode}
            className="flex cursor-pointer items-start gap-3 rounded-xl border p-4 font-normal has-data-checked:border-foreground has-data-checked:bg-muted"
          >
            <RadioGroupItem value={mode} className="mt-0.5" />
            <span className="flex flex-col gap-1">
              <span className="font-medium">{t(`${mode}.label`)}</span>
              <span className="text-sm text-muted-foreground">
                {mode === "request" ? t("request.hint", { hours: requestResponseHours }) : t("instant.hint")}
              </span>
            </span>
          </Label>
        ))}
      </RadioGroup>

      {instantBook && (
        <div className="flex items-start gap-3 rounded-xl border p-4">
          <Checkbox id="good-track-record" checked={goodTrackRecord} onCheckedChange={setGoodTrackRecord} />
          <div className="flex flex-col gap-1">
            <Label htmlFor="good-track-record">{t("goodTrackRecord")}</Label>
            <p className="text-sm text-muted-foreground">{t("goodTrackRecordHint")}</p>
          </div>
        </div>
      )}

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">{t("stayLength")}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            name="minNights"
            label={t("minNights")}
            inputMode="numeric"
            value={minNights}
            onChange={(event) => setMinNights(event.target.value)}
            error={form.fieldErrors.minNights}
          />
          <TextField
            name="maxNights"
            label={t("maxNights")}
            inputMode="numeric"
            value={maxNights}
            onChange={(event) => setMaxNights(event.target.value)}
            description={t("maxNightsHint", { max: LISTING_MAX_NIGHTS })}
            error={form.fieldErrors.maxNights}
          />
        </div>
      </section>
    </StepForm>
  );
}
