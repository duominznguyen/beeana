"use client";

import { signInSchema } from "@beeana/shared";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { FormError } from "@/components/forms/form-error";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextField } from "@/components/forms/text-field";
import { FieldGroup } from "@/components/ui/field";
import { Link } from "@/i18n/navigation";
import { ApiError, apiFetch } from "@/lib/api/client";
import { hardNavigate, safeRedirectPath } from "@/lib/auth/redirect";
import { useApiForm } from "@/lib/forms/use-api-form";

export function LoginForm() {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const params = useSearchParams();
  const next = safeRedirectPath(params.get("next"), `/${locale}`);
  // Đăng nhập Google thất bại thì API chuyển về đây kèm ?error=<mã lỗi>
  const [oauthError, setOauthError] = useState(() => {
    const code = params.get("error");
    return code ? new ApiError(0, code, "Google sign-in failed") : null;
  });

  const form = useApiForm(signInSchema, async (data) => {
    setOauthError(null);
    await apiFetch("/auth/sign-in", { method: "POST", json: data });
    return hardNavigate(next);
  });

  return (
    <form onSubmit={form.onSubmit} noValidate className="flex flex-col gap-5">
      <FormError error={form.error ?? oauthError} />
      <FieldGroup>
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
          autoComplete="current-password"
          label={t("password")}
          error={form.fieldErrors.password}
          labelAside={
            <Link href="/forgot-password" className="text-sm text-muted-foreground hover:text-foreground hover:underline">
              {t("login.forgotPassword")}
            </Link>
          }
        />
      </FieldGroup>
      <SubmitButton pending={form.pending} size="lg" className="w-full">
        {t("login.submit")}
      </SubmitButton>
    </form>
  );
}
