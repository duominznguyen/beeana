"use client";

import { ErrorCode, PASSWORD_MIN_LENGTH, resetPasswordSchema } from "@beeana/shared";
import { CircleAlertIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { z } from "zod";
import { FormError } from "@/components/forms/form-error";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextField } from "@/components/forms/text-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { FieldGroup } from "@/components/ui/field";
import { Link } from "@/i18n/navigation";
import { ApiError, apiFetch } from "@/lib/api/client";
import { hardNavigate } from "@/lib/auth/redirect";
import { useApiForm } from "@/lib/forms/use-api-form";

/** Ô "nhập lại mật khẩu" chỉ kiểm tra trên trình duyệt, không gửi lên API */
const formSchema = resetPasswordSchema
  .extend({ confirmPassword: z.string() })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    error: "passwordMismatch",
  });

export function ResetPasswordForm() {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const token = useSearchParams().get("token");

  // Đặt mật khẩu xong API đăng nhập luôn (và thu hồi mọi phiên cũ)
  const form = useApiForm(formSchema, async ({ token, password }) => {
    await apiFetch("/auth/password/reset", { method: "POST", json: { token, password } });
    return hardNavigate(`/${locale}`);
  });

  if (!token) {
    return <MissingToken />;
  }

  return (
    <form onSubmit={form.onSubmit} noValidate className="flex flex-col gap-5">
      <FormError error={form.error ?? (form.fieldErrors.token ? INVALID_LINK : null)} />
      <input type="hidden" name="token" value={token} />
      <FieldGroup>
        <TextField
          name="password"
          type="password"
          autoComplete="new-password"
          label={t("reset.password")}
          description={t("signup.passwordHint", { min: PASSWORD_MIN_LENGTH })}
          error={form.fieldErrors.password}
        />
        <TextField
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          label={t("reset.confirmPassword")}
          error={form.fieldErrors.confirmPassword}
        />
      </FieldGroup>
      <SubmitButton pending={form.pending} size="lg" className="w-full">
        {t("reset.submit")}
      </SubmitButton>
      <Link href="/forgot-password" className="text-center text-sm text-muted-foreground hover:text-foreground hover:underline">
        {t("reset.requestNew")}
      </Link>
    </form>
  );
}

/** Token sai định dạng (vd link bị cắt) cũng là link hỏng */
const INVALID_LINK = new ApiError(400, ErrorCode.INVALID_LINK, "Invalid link");

function MissingToken() {
  const t = useTranslations("Auth");
  return (
    <div className="flex flex-col gap-4">
      <Alert variant="destructive">
        <CircleAlertIcon />
        <AlertDescription>{t("missingToken")}</AlertDescription>
      </Alert>
      <Link href="/forgot-password" className="text-center text-sm font-medium text-primary hover:underline">
        {t("reset.requestNew")}
      </Link>
    </div>
  );
}
