"use client";

import { BIO_MAX_LENGTH, updateProfileSchema } from "@beeana/shared";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FormError } from "@/components/forms/form-error";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextAreaField, TextField } from "@/components/forms/text-field";
import { FieldGroup } from "@/components/ui/field";
import { apiFetch } from "@/lib/api/client";
import { useApiForm } from "@/lib/forms/use-api-form";

interface ProfileFormProps {
  profile: { firstName: string; lastName: string; bio: string | null };
}

export function ProfileForm({ profile }: ProfileFormProps) {
  const t = useTranslations("Account.profile");
  const tAuth = useTranslations("Auth");
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [saved, setSaved] = useState(false);

  const form = useApiForm(updateProfileSchema, async (data) => {
    setSaved(false);
    await apiFetch("/me", { method: "PATCH", json: data });
    setSaved(true);
    // Tên mới hiện ngay trên header và các phần khác của trang
    startRefresh(() => router.refresh());
  });

  return (
    <form onSubmit={form.onSubmit} onChange={() => setSaved(false)} noValidate className="flex flex-col gap-5">
      <FormError error={form.error} />
      <FieldGroup>
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            name="lastName"
            autoComplete="family-name"
            label={tAuth("lastName")}
            defaultValue={profile.lastName}
            error={form.fieldErrors.lastName}
          />
          <TextField
            name="firstName"
            autoComplete="given-name"
            label={tAuth("firstName")}
            defaultValue={profile.firstName}
            error={form.fieldErrors.firstName}
          />
        </div>
        <TextAreaField
          name="bio"
          rows={4}
          maxLength={BIO_MAX_LENGTH}
          label={t("bio")}
          description={t("bioHint", { max: BIO_MAX_LENGTH })}
          defaultValue={profile.bio ?? ""}
          error={form.fieldErrors.bio}
        />
      </FieldGroup>
      <div className="flex items-center gap-3">
        <SubmitButton pending={form.pending || refreshing}>{t("save")}</SubmitButton>
        {saved && !refreshing && (
          <p role="status" className="text-sm text-muted-foreground">
            {t("saved")}
          </p>
        )}
      </div>
    </form>
  );
}
