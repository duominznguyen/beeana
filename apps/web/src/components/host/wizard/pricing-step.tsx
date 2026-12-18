"use client";

import {
  listingPricingSchema,
  type HostOverview,
  type ListingDetail,
} from "@beeana/shared";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { TextField } from "@/components/forms/text-field";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { StepForm } from "./step-form";
import { useStepSave } from "./use-step-save";

type PricingSettings = Pick<HostOverview, "newListingPromo" | "weeklyDiscountMinNights" | "monthlyDiscountMinNights">;

/** Ô nhập số nguyên: chuỗi rỗng là chưa nhập (null), bỏ dấu chấm/phẩy phân cách hàng nghìn */
function toNumber(value: string): number | null {
  const digits = value.replace(/[.,\s]/g, "");
  return digits === "" ? null : Number(digits);
}

export function PricingStep({ listing, settings }: { listing: ListingDetail; settings: PricingSettings }) {
  const t = useTranslations("Wizard.pricing");
  const format = useFormatter();
  const [basePrice, setBasePrice] = useState(listing.basePrice?.toString() ?? "");
  const [weekly, setWeekly] = useState(listing.weeklyDiscountPercent !== null);
  const [weeklyPercent, setWeeklyPercent] = useState(listing.weeklyDiscountPercent?.toString() ?? "10");
  const [monthly, setMonthly] = useState(listing.monthlyDiscountPercent !== null);
  const [monthlyPercent, setMonthlyPercent] = useState(listing.monthlyDiscountPercent?.toString() ?? "20");
  const [promo, setPromo] = useState(listing.newListingPromoEnabled);
  const form = useStepSave(listing.id, "pricing", listingPricingSchema);
  const price = toNumber(basePrice);

  return (
    <StepForm
      listing={listing}
      step="pricing"
      title={t("title")}
      description={t("description")}
      onSave={() =>
        form.run({
          basePrice: price as number,
          weeklyDiscountPercent: weekly ? toNumber(weeklyPercent) : null,
          monthlyDiscountPercent: monthly ? toNumber(monthlyPercent) : null,
          newListingPromoEnabled: promo,
        })
      }
      pending={form.pending}
      error={form.error}
    >
      <TextField
        name="basePrice"
        label={t("basePrice")}
        inputMode="numeric"
        value={basePrice}
        onChange={(event) => setBasePrice(event.target.value)}
        placeholder="1.000.000"
        description={
          price && Number.isFinite(price)
            ? t("perNight", { price: format.number(price, { style: "currency", currency: listing.currency }) })
            : t("basePriceHint")
        }
        error={form.fieldErrors.basePrice}
      />

      <section className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">{t("discounts")}</h2>
          <p className="text-sm text-muted-foreground">{t("discountsHint")}</p>
        </div>
        <DiscountRow
          id="weekly"
          checked={weekly}
          onCheckedChange={setWeekly}
          label={t("weekly", { nights: settings.weeklyDiscountMinNights })}
          percent={weeklyPercent}
          onPercentChange={setWeeklyPercent}
          error={form.fieldErrors.weeklyDiscountPercent}
          percentLabel={t("percent")}
        />
        <DiscountRow
          id="monthly"
          checked={monthly}
          onCheckedChange={setMonthly}
          label={t("monthly", { nights: settings.monthlyDiscountMinNights })}
          percent={monthlyPercent}
          onPercentChange={setMonthlyPercent}
          error={form.fieldErrors.monthlyDiscountPercent}
          percentLabel={t("percent")}
        />
        <div className="flex items-start justify-between gap-4 rounded-xl border p-4">
          <div className="flex flex-col gap-1">
            <Label htmlFor="promo">{t("promo")}</Label>
            <p className="text-sm text-muted-foreground">
              {t("promoHint", {
                percent: settings.newListingPromo.percent,
                bookings: settings.newListingPromo.bookings,
              })}
            </p>
          </div>
          <Switch id="promo" checked={promo} onCheckedChange={setPromo} />
        </div>
      </section>
    </StepForm>
  );
}

interface DiscountRowProps {
  id: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: string;
  percent: string;
  onPercentChange: (value: string) => void;
  percentLabel: string;
  error?: string;
}

function DiscountRow({
  id,
  checked,
  onCheckedChange,
  label,
  percent,
  onPercentChange,
  percentLabel,
  error,
}: DiscountRowProps) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border p-4">
      <div className="flex items-center gap-3">
        <Checkbox id={`${id}-enabled`} checked={checked} onCheckedChange={onCheckedChange} />
        <Label htmlFor={`${id}-enabled`}>{label}</Label>
      </div>
      {checked && (
        <div className="max-w-40">
          <TextField
            name={`${id}Percent`}
            label={percentLabel}
            inputMode="numeric"
            value={percent}
            maxLength={2}
            onChange={(event) => onPercentChange(event.target.value)}
            error={error}
          />
        </div>
      )}
    </div>
  );
}
