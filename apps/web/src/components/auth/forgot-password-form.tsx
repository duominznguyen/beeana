"use client";

import { emailSchema } from "@beeana/shared";
import { MailCheckIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { FormError } from "@/components/forms/form-error";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextField } from "@/components/forms/text-field";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { apiFetch } from "@/lib/api/client";
import { useApiForm } from "@/lib/forms/use-api-form";

export function ForgotPasswordForm() {
  const t = useTranslations("Auth");
  const [sentTo, setSentTo] = useState<string | null>(null);

  // API luôn trả 202 dù email có tồn tại hay không, để không lộ ai đã đăng ký
  const form = useApiForm(emailSchema, async (data) => {
    await apiFetch("/auth/password/forgot", { method: "POST", json: data });
    setSentTo(data.email);
  });

  if (sentTo) {
    return (
      <Alert>
        <MailCheckIcon />
        <AlertTitle>{t("forgot.sentTitle")}</AlertTitle>
        <AlertDescription>{t("forgot.sent", { email: sentTo })}</AlertDescription>
      </Alert>
    );
  }

  return (
    <form onSubmit={form.onSubmit} noValidate className="flex flex-col gap-5">
      <FormError error={form.error} />
      <TextField
        name="email"
        type="email"
        autoComplete="email"
        label={t("email")}
        error={form.fieldErrors.email}
      />
      <SubmitButton pending={form.pending} size="lg" className="w-full">
        {t("forgot.submit")}
      </SubmitButton>
    </form>
  );
}
