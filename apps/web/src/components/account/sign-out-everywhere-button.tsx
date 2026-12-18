"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { FormError } from "@/components/forms/form-error";
import { apiFetch } from "@/lib/api/client";
import { hardNavigate } from "@/lib/auth/redirect";

export function SignOutEverywhereButton() {
  const t = useTranslations("Account.security");
  const locale = useLocale();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function signOutEverywhere() {
    setPending(true);
    setError(null);
    try {
      await apiFetch("/auth/sign-out-everywhere", { method: "POST" });
      await hardNavigate(`/${locale}/login`);
    } catch (caught) {
      setError(caught);
      setPending(false);
    }
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button variant="outline" />}>{t("signOutEverywhere")}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("signOutEverywhereTitle")}</AlertDialogTitle>
          <AlertDialogDescription>{t("signOutEverywhereHint")}</AlertDialogDescription>
        </AlertDialogHeader>
        <FormError error={error} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>{t("cancel")}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={signOutEverywhere} disabled={pending}>
            {pending && <Spinner data-icon="inline-start" aria-hidden="true" />}
            {t("signOutEverywhereConfirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
