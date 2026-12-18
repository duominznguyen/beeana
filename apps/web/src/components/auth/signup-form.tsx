"use client";

import { PASSWORD_MIN_LENGTH, signUpSchema } from "@beeana/shared";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { FormError } from "@/components/forms/form-error";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextField } from "@/components/forms/text-field";
import { FieldGroup } from "@/components/ui/field";
import { apiFetch } from "@/lib/api/client";
import { hardNavigate, safeRedirectPath } from "@/lib/auth/redirect";
import { useApiForm } from "@/lib/forms/use-api-form";

export function SignupForm() {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const next = safeRedirectPath(useSearchParams().get("next"), `/${locale}`);

  // Đăng ký xong là đăng nhập luôn; email xác minh được gửi, trang đích hiện lời nhắc xác minh
  const form = useApiForm(signUpSchema, async (data) => {
    await apiFetch("/auth/sign-up", { method: "POST", json: data });
    return hardNavigate(next);
  });

  return (
    <form onSubmit={form.onSubmit} noValidate className="flex flex-col gap-5">
      <FormError error={form.error} />
      <FieldGroup>
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            name="lastName"
            autoComplete="family-name"
            label={t("lastName")}
            error={form.fieldErrors.lastName}
          />
          <TextField
            name="firstName"
            autoComplete="given-name"
            label={t("firstName")}
            error={form.fieldErrors.firstName}
          />
        </div>
        <p className="-mt-3 text-sm text-muted-foreground">{t("signup.nameHint")}</p>
        <TextField
          name="email"
          type="email"
          autoComplete="email"
          label={t("email")}
          error={form.fieldErrors.email}
        />
        <TextField
          name="password"
          type="password"
          autoComplete="new-password"
          label={t("password")}
          description={t("signup.passwordHint", { min: PASSWORD_MIN_LENGTH })}
          error={form.fieldErrors.password}
        />
      </FieldGroup>
      <SubmitButton pending={form.pending} size="lg" className="w-full">
        {t("signup.submit")}
      </SubmitButton>
    </form>
  );
}
