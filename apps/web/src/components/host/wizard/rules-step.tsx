"use client";

import {
  CANCELLATION_POLICIES,
  LISTING_CHECK_IN_INSTRUCTIONS_MAX_LENGTH,
  LISTING_RULES_MAX_LENGTH,
  listingRulesSchema,
  type CancellationPolicies,
  type CancellationPolicy,
  type ListingDetail,
} from "@beeana/shared";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { TextAreaField, TextField } from "@/components/forms/text-field";
import { CancellationRuleText } from "@/components/listing/cancellation-rule-text";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { StepForm } from "./step-form";
import { useStepSave } from "./use-step-save";

const HOUSE_RULES = ["petsAllowed", "smokingAllowed", "eventsAllowed"] as const;

export function RulesStep({ listing, policies }: { listing: ListingDetail; policies: CancellationPolicies }) {
  const t = useTranslations("Wizard.rules");
  const tl = useTranslations("Listing");
  const [policy, setPolicy] = useState<CancellationPolicy>(listing.cancellationPolicy);
  const [checkInStart, setCheckInStart] = useState(listing.checkInStartTime ?? "14:00");
  const [flexibleCheckIn, setFlexibleCheckIn] = useState(
    listing.checkInStartTime !== null && listing.checkInEndTime === null,
  );
  const [checkInEnd, setCheckInEnd] = useState(listing.checkInEndTime ?? "22:00");
  const [checkOut, setCheckOut] = useState(listing.checkOutTime ?? "12:00");
  const [rules, setRules] = useState({
    petsAllowed: listing.petsAllowed,
    smokingAllowed: listing.smokingAllowed,
    eventsAllowed: listing.eventsAllowed,
  });
  const [additional, setAdditional] = useState(listing.additionalRules ?? "");
  const [instructions, setInstructions] = useState(listing.checkInInstructions ?? "");
  const form = useStepSave(listing.id, "rules", listingRulesSchema);

  return (
    <StepForm
      listing={listing}
      step="rules"
      title={t("title")}
      description={t("description")}
      onSave={() =>
        form.run({
          cancellationPolicy: policy,
          checkInStartTime: checkInStart,
          checkInEndTime: flexibleCheckIn ? null : checkInEnd,
          checkOutTime: checkOut,
          ...rules,
          additionalRules: additional,
          checkInInstructions: instructions,
        })
      }
      pending={form.pending}
      error={form.error}
    >
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{t("cancellation")}</h2>
        <RadioGroup
          value={policy}
          onValueChange={(value) => setPolicy(value as CancellationPolicy)}
          aria-label={t("cancellation")}
          className="gap-3"
        >
          {CANCELLATION_POLICIES.map((value) => (
            <Label
              key={value}
              className="flex cursor-pointer items-start gap-3 rounded-xl border p-4 font-normal has-data-checked:border-foreground has-data-checked:bg-muted"
            >
              <RadioGroupItem value={value} className="mt-0.5" />
              <span className="flex flex-col gap-1">
                <span className="font-medium">{tl(`cancellation.${value}`)}</span>
                <span className="text-sm text-muted-foreground">
                  <CancellationRuleText rule={policies[value]} />
                </span>
              </span>
            </Label>
          ))}
        </RadioGroup>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">{t("times")}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            name="checkInStartTime"
            type="time"
            label={t("checkInStart")}
            value={checkInStart}
            onChange={(event) => setCheckInStart(event.target.value)}
            error={form.fieldErrors.checkInStartTime}
          />
          <TextField
            name="checkInEndTime"
            type="time"
            label={t("checkInEnd")}
            value={checkInEnd}
            disabled={flexibleCheckIn}
            onChange={(event) => setCheckInEnd(event.target.value)}
            error={form.fieldErrors.checkInEndTime}
          />
          <TextField
            name="checkOutTime"
            type="time"
            label={t("checkOut")}
            value={checkOut}
            onChange={(event) => setCheckOut(event.target.value)}
            error={form.fieldErrors.checkOutTime}
          />
        </div>
        <div className="flex items-center gap-3">
          <Checkbox id="flexible-check-in" checked={flexibleCheckIn} onCheckedChange={setFlexibleCheckIn} />
          <Label htmlFor="flexible-check-in">{t("flexibleCheckIn")}</Label>
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">{t("houseRules")}</h2>
        {HOUSE_RULES.map((rule) => (
          <div key={rule} className="flex items-center justify-between gap-4 py-2">
            <Label htmlFor={rule}>{t(rule)}</Label>
            <Switch
              id={rule}
              checked={rules[rule]}
              onCheckedChange={(checked) => setRules((current) => ({ ...current, [rule]: checked }))}
            />
          </div>
        ))}
      </section>

      <TextAreaField
        name="additionalRules"
        label={t("additional")}
        rows={4}
        maxLength={LISTING_RULES_MAX_LENGTH}
        value={additional}
        onChange={(event) => setAdditional(event.target.value)}
        placeholder={t("additionalPlaceholder")}
        error={form.fieldErrors.additionalRules}
      />

      <TextAreaField
        name="checkInInstructions"
        label={t("instructions")}
        description={t("instructionsHint")}
        rows={4}
        maxLength={LISTING_CHECK_IN_INSTRUCTIONS_MAX_LENGTH}
        value={instructions}
        onChange={(event) => setInstructions(event.target.value)}
        placeholder={t("instructionsPlaceholder")}
        error={form.fieldErrors.checkInInstructions}
      />
    </StepForm>
  );
}
