"use client";

import {
  LISTING_DESCRIPTION_MAX_LENGTH,
  LISTING_TITLE_MAX_LENGTH,
  listingDescriptionSchema,
  type ListingDetail,
} from "@beeana/shared";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { TextAreaField, TextField } from "@/components/forms/text-field";
import { StepForm } from "./step-form";
import { useStepSave } from "./use-step-save";

export function DescriptionStep({ listing }: { listing: ListingDetail }) {
  const t = useTranslations("Wizard.description");
  const [title, setTitle] = useState(listing.title ?? "");
  const [description, setDescription] = useState(listing.description ?? "");
  const form = useStepSave(listing.id, "description", listingDescriptionSchema);

  return (
    <StepForm
      listing={listing}
      step="description"
      title={t("title")}
      description={t("description")}
      onSave={() => form.run({ title, description })}
      pending={form.pending}
      error={form.error}
    >
      <TextField
        name="title"
        label={t("titleLabel")}
        value={title}
        maxLength={LISTING_TITLE_MAX_LENGTH}
        onChange={(event) => setTitle(event.target.value)}
        placeholder={t("titlePlaceholder")}
        description={t("counter", { count: title.length, max: LISTING_TITLE_MAX_LENGTH })}
        error={form.fieldErrors.title}
      />
      <TextAreaField
        name="description"
        label={t("descriptionLabel")}
        value={description}
        rows={8}
        maxLength={LISTING_DESCRIPTION_MAX_LENGTH}
        onChange={(event) => setDescription(event.target.value)}
        placeholder={t("descriptionPlaceholder")}
        description={t("counter", { count: description.length, max: LISTING_DESCRIPTION_MAX_LENGTH })}
        error={form.fieldErrors.description}
      />
    </StepForm>
  );
}
