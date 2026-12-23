"use client";

import {
  CANCELLATION_POLICIES,
  CANCELLATION_TIERS_MAX,
  HOST_FEE_BPS_MAX,
  REQUEST_RESPONSE_HOURS_RANGE,
  REVIEW_WINDOW_DAYS_RANGE,
  cancellationRuleSchema,
  updateSettingSchema,
  type AdminSettingEntry,
  type AdminSettings,
  type CancellationPolicies,
  type CancellationPolicy,
  type CancellationRule,
  type EditableSettingKey,
} from "@beeana/shared";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { FormError } from "@/components/forms/form-error";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextField } from "@/components/forms/text-field";
import { CancellationRuleText } from "@/components/listing/cancellation-rule-text";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiFetch } from "@/lib/api/client";
import { useValidationMessage } from "@/lib/forms/messages";
import { useJsonForm } from "@/lib/forms/use-json-form";

/** Số nhập tay: chuỗi rỗng thành NaN để schema báo "bắt buộc" */
function toNumber(text: string): number {
  return text.trim() === "" ? Number.NaN : Number(text);
}

/** Các ô cấu hình (A6): mỗi ô lưu riêng; lưu xong cả trang hiện giá trị mới do API trả về */
export function SettingsForms({ initial }: { initial: AdminSettings }) {
  const t = useTranslations("AdminSettings");
  const [source, setSource] = useState(initial);
  const [settings, setSettings] = useState(initial);
  if (source !== initial) {
    setSource(initial);
    setSettings(initial);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <NumberSetting
          settingKey="booking.hostFeeBps"
          entry={settings["booking.hostFeeBps"]}
          title={t("hostFee.title")}
          description={t("hostFee.description")}
          label={t("hostFee.label")}
          range={t("hostFee.range", { max: HOST_FEE_BPS_MAX / 100 })}
          // Hiển thị theo %, lưu theo basis points (1500 = 15%)
          display={(bps) => String(bps / 100)}
          parse={(text) => Math.round(toNumber(text.replace(",", ".")) * 100)}
          inputProps={{ min: 0, max: HOST_FEE_BPS_MAX / 100, step: 0.1, inputMode: "decimal" }}
          onSaved={setSettings}
        />
        <NumberSetting
          settingKey="booking.requestResponseHours"
          entry={settings["booking.requestResponseHours"]}
          title={t("requestHours.title")}
          description={t("requestHours.description")}
          label={t("requestHours.label")}
          range={t("requestHours.range", REQUEST_RESPONSE_HOURS_RANGE)}
          display={String}
          parse={toNumber}
          inputProps={{
            min: REQUEST_RESPONSE_HOURS_RANGE.min,
            max: REQUEST_RESPONSE_HOURS_RANGE.max,
            step: 1,
          }}
          onSaved={setSettings}
        />
        <NumberSetting
          settingKey="review.windowDays"
          entry={settings["review.windowDays"]}
          title={t("reviewDays.title")}
          description={t("reviewDays.description")}
          label={t("reviewDays.label")}
          range={t("reviewDays.range", REVIEW_WINDOW_DAYS_RANGE)}
          display={String}
          parse={toNumber}
          inputProps={{ min: REVIEW_WINDOW_DAYS_RANGE.min, max: REVIEW_WINDOW_DAYS_RANGE.max, step: 1 }}
          onSaved={setSettings}
        />
      </div>
      <CancellationPoliciesForm entry={settings["cancellation.policies"]} onSaved={setSettings} />
    </div>
  );
}

function useSaveSetting(onSaved: (settings: AdminSettings) => void) {
  const [saved, setSaved] = useState(false);
  const form = useJsonForm(updateSettingSchema, async (data) => {
    onSaved(await apiFetch<AdminSettings>("/admin/settings", { method: "PUT", json: data }));
    setSaved(true);
  });
  return { ...form, saved, setSaved };
}

function UpdatedBy({ entry }: { entry: AdminSettingEntry<unknown> }) {
  const t = useTranslations("AdminSettings");
  const tCommon = useTranslations("Common");
  const format = useFormatter();
  if (!entry.updatedBy || !entry.updatedAt) {
    return <p className="text-xs text-muted-foreground">{t("neverUpdated")}</p>;
  }
  return (
    <p className="text-xs text-muted-foreground">
      {t("updatedBy", {
        name: tCommon("fullName", {
          firstName: entry.updatedBy.firstName,
          lastName: entry.updatedBy.lastName,
        }),
        date: format.dateTime(new Date(entry.updatedAt), { dateStyle: "medium", timeStyle: "short" }),
      })}
    </p>
  );
}

function SavedNote({ saved }: { saved: boolean }) {
  const t = useTranslations("AdminSettings");
  return (
    <span role="status" className="text-sm text-muted-foreground">
      {saved ? t("saved") : null}
    </span>
  );
}

type NumberKey = Exclude<EditableSettingKey, "cancellation.policies">;

function NumberSetting({
  settingKey,
  entry,
  title,
  description,
  label,
  range,
  display,
  parse,
  inputProps,
  onSaved,
}: {
  settingKey: NumberKey;
  entry: AdminSettingEntry<number>;
  title: string;
  description: string;
  label: string;
  /** Khoảng cho phép, hiện dưới ô nhập */
  range: string;
  display: (value: number) => string;
  parse: (text: string) => number;
  inputProps: { min: number; max: number; step: number; inputMode?: "decimal" };
  onSaved: (settings: AdminSettings) => void;
}) {
  const t = useTranslations("AdminSettings");
  const [text, setText] = useState(display(entry.value));
  const form = useSaveSetting(onSaved);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    form.setSaved(false);
    await form.run({ key: settingKey, value: parse(text) });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
          <FormError error={form.error} />
          <TextField
            name={settingKey}
            type="number"
            label={label}
            description={range}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              form.setSaved(false);
            }}
            error={form.fieldErrors.value}
            {...inputProps}
          />
          <div className="flex items-center gap-3">
            <SubmitButton pending={form.pending}>{t("save")}</SubmitButton>
            <SavedNote saved={form.saved} />
          </div>
          <UpdatedBy entry={entry} />
        </form>
      </CardContent>
    </Card>
  );
}

/** Bản nháp của một quy tắc: giữ chuỗi người dùng gõ, đổi sang số khi lưu */
interface TierDraft {
  hours: string;
  percent: string;
  excludeFirstNight: boolean;
}
interface RuleDraft {
  grace: boolean;
  graceHours: string;
  graceDays: string;
  tiers: TierDraft[];
}

function toDraft(rule: CancellationRule): RuleDraft {
  return {
    grace: rule.gracePeriod !== undefined,
    graceHours: String(rule.gracePeriod?.hoursAfterBooking ?? 48),
    graceDays: String(rule.gracePeriod?.minDaysBeforeCheckIn ?? 14),
    tiers: rule.tiers.map((tier) => ({
      hours: String(tier.minHoursBeforeCheckIn),
      percent: String(tier.refundPercent),
      excludeFirstNight: tier.excludeFirstNight === true,
    })),
  };
}

function fromDraft(draft: RuleDraft): CancellationRule {
  return {
    ...(draft.grace && {
      gracePeriod: {
        hoursAfterBooking: toNumber(draft.graceHours),
        minDaysBeforeCheckIn: toNumber(draft.graceDays),
      },
    }),
    tiers: draft.tiers.map((tier, index) => ({
      // Mức cuối luôn áp dụng tới giờ nhận phòng
      minHoursBeforeCheckIn: index === draft.tiers.length - 1 ? 0 : toNumber(tier.hours),
      refundPercent: toNumber(tier.percent),
      ...(tier.excludeFirstNight && { excludeFirstNight: true }),
    })),
  };
}

function CancellationPoliciesForm({
  entry,
  onSaved,
}: {
  entry: AdminSettingEntry<CancellationPolicies>;
  onSaved: (settings: AdminSettings) => void;
}) {
  const t = useTranslations("AdminSettings");
  const tListing = useTranslations("Listing");
  const [drafts, setDrafts] = useState(
    () =>
      Object.fromEntries(
        CANCELLATION_POLICIES.map((policy) => [policy, toDraft(entry.value[policy])]),
      ) as Record<CancellationPolicy, RuleDraft>,
  );
  const form = useSaveSetting(onSaved);

  function update(policy: CancellationPolicy, change: (draft: RuleDraft) => RuleDraft) {
    setDrafts((current) => ({ ...current, [policy]: change(current[policy]) }));
    form.setSaved(false);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    form.setSaved(false);
    const value = Object.fromEntries(
      CANCELLATION_POLICIES.map((policy) => [policy, fromDraft(drafts[policy])]),
    ) as CancellationPolicies;
    await form.run({ key: "cancellation.policies", value });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{t("cancellation.title")}</h2>
        </CardTitle>
        <CardDescription>{t("cancellation.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
          <FormError error={form.error} />
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            {CANCELLATION_POLICIES.map((policy) => (
              <RuleEditor
                key={policy}
                policy={policy}
                title={tListing(`cancellation.${policy}`)}
                draft={drafts[policy]}
                errors={form.fieldErrors}
                onChange={(change) => update(policy, change)}
              />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <SubmitButton pending={form.pending}>{t("cancellation.saveAll")}</SubmitButton>
            <SavedNote saved={form.saved} />
          </div>
          <UpdatedBy entry={entry} />
        </form>
      </CardContent>
    </Card>
  );
}

function RuleEditor({
  policy,
  title,
  draft,
  errors,
  onChange,
}: {
  policy: CancellationPolicy;
  title: string;
  draft: RuleDraft;
  errors: Partial<Record<string, string>>;
  onChange: (change: (draft: RuleDraft) => RuleDraft) => void;
}) {
  const t = useTranslations("AdminSettings.cancellation");
  const validation = useValidationMessage();
  const id = useId();
  const path = (rest: string) => `value.${policy}.${rest}`;
  const rule = fromDraft(draft);
  const valid = cancellationRuleSchema.safeParse(rule).success;
  const setTier = (index: number, change: Partial<TierDraft>) =>
    onChange((current) => ({
      ...current,
      tiers: current.tiers.map((tier, position) => (position === index ? { ...tier, ...change } : tier)),
    }));

  return (
    <fieldset className="flex min-w-0 flex-col gap-4 rounded-xl border p-4">
      <legend className="px-1 text-base font-semibold">{title}</legend>

      <div className="flex flex-col gap-3">
        <div className="flex items-start gap-3">
          <Checkbox
            id={`${id}-grace`}
            checked={draft.grace}
            onCheckedChange={(checked) => onChange((current) => ({ ...current, grace: checked === true }))}
            className="mt-0.5"
          />
          <Label htmlFor={`${id}-grace`} className="font-normal">
            {t("grace")}
          </Label>
        </div>
        {draft.grace && (
          <div className="grid gap-3 sm:grid-cols-2">
            <NumberInput
              label={t("graceHours")}
              value={draft.graceHours}
              onChange={(graceHours) => onChange((current) => ({ ...current, graceHours }))}
              error={validation(errors[path("gracePeriod.hoursAfterBooking")])}
            />
            <NumberInput
              label={t("graceDays")}
              value={draft.graceDays}
              onChange={(graceDays) => onChange((current) => ({ ...current, graceDays }))}
              error={validation(errors[path("gracePeriod.minDaysBeforeCheckIn")])}
            />
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <p className="text-sm font-medium">{t("tiers")}</p>
        <ol className="flex flex-col gap-3">
          {draft.tiers.map((tier, index) => {
            const last = index === draft.tiers.length - 1;
            const hours = toNumber(tier.hours);
            return (
              <li key={index} className="flex flex-col gap-2 rounded-lg bg-muted/50 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">{t("tier", { index: index + 1 })}</span>
                  {draft.tiers.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      aria-label={t("removeTier", { index: index + 1 })}
                      onClick={() =>
                        onChange((current) => ({
                          ...current,
                          tiers: current.tiers.filter((_, position) => position !== index),
                        }))
                      }
                    >
                      <Trash2Icon />
                    </Button>
                  )}
                </div>
                <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_7rem]">
                  {last ? (
                    <div className="flex flex-col gap-1.5">
                      <span className="text-sm text-muted-foreground">{t("tierHours")}</span>
                      <span className="flex h-8 items-center text-sm">{t("untilCheckIn")}</span>
                    </div>
                  ) : (
                    <NumberInput
                      label={t("tierHours")}
                      value={tier.hours}
                      onChange={(value) => setTier(index, { hours: value })}
                      hint={
                        hours >= 24 && hours % 24 === 0 ? t("hoursAsDays", { days: hours / 24 }) : undefined
                      }
                      error={validation(errors[path(`tiers.${index}.minHoursBeforeCheckIn`)])}
                    />
                  )}
                  <NumberInput
                    label={t("tierPercent")}
                    value={tier.percent}
                    onChange={(value) => setTier(index, { percent: value })}
                    error={validation(errors[path(`tiers.${index}.refundPercent`)])}
                  />
                </div>
                {last && errors[path(`tiers.${index}.minHoursBeforeCheckIn`)] && (
                  <p role="alert" className="text-sm text-destructive">
                    {validation(errors[path(`tiers.${index}.minHoursBeforeCheckIn`)])}
                  </p>
                )}
                <div className="flex items-center gap-2">
                  <Checkbox
                    id={`${id}-exclude-${index}`}
                    checked={tier.excludeFirstNight}
                    onCheckedChange={(checked) => setTier(index, { excludeFirstNight: checked === true })}
                  />
                  <Label htmlFor={`${id}-exclude-${index}`} className="font-normal">
                    {t("excludeFirstNight")}
                  </Label>
                </div>
              </li>
            );
          })}
        </ol>
        {draft.tiers.length < CANCELLATION_TIERS_MAX && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-fit"
            onClick={() =>
              onChange((current) => {
                // Thêm một mức ngay trên mức cuối (mức cuối luôn là "tới giờ nhận phòng")
                const tiers = [...current.tiers];
                tiers.splice(tiers.length - 1, 0, { hours: "24", percent: "50", excludeFirstNight: false });
                return { ...current, tiers };
              })
            }
          >
            <PlusIcon data-icon="inline-start" aria-hidden="true" />
            {t("addTier")}
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-1 rounded-lg border border-dashed p-3 text-sm">
        <span className="font-medium">{t("preview")}</span>
        <p className="text-muted-foreground" aria-live="polite">
          {valid ? <CancellationRuleText rule={rule} /> : t("invalidPreview")}
        </p>
      </div>
    </fieldset>
  );
}

function NumberInput({
  label,
  value,
  onChange,
  hint,
  error,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: ReactNode;
  error?: string;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-sm font-normal text-muted-foreground">
        {label}
      </Label>
      <Input
        id={id}
        type="number"
        min={0}
        inputMode="numeric"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
      />
      {hint && !error && (
        <span id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </span>
      )}
      {error && (
        <span id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </span>
      )}
    </div>
  );
}
