"use client";

import { CircleAlertIcon, CircleCheckIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { FormError } from "@/components/forms/form-error";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Link } from "@/i18n/navigation";
import { apiFetch } from "@/lib/api/client";

type State = { kind: "idle" } | { kind: "pending" } | { kind: "done" } | { kind: "error"; error: unknown };

/**
 * Xác minh khi người dùng bấm nút, không tự gửi lúc mở trang: một số trình quét email
 * tự mở mọi link trong thư, nếu tự gửi thì link bị dùng mất trước khi người dùng thấy.
 */
export function VerifyEmailCard() {
  const t = useTranslations("Auth");
  const router = useRouter();
  const token = useSearchParams().get("token");
  const [state, setState] = useState<State>({ kind: "idle" });

  async function verify() {
    setState({ kind: "pending" });
    try {
      await apiFetch("/auth/email/verify", { method: "POST", json: { token } });
      setState({ kind: "done" });
      // Ẩn lời nhắc xác minh trên header nếu đang đăng nhập
      router.refresh();
    } catch (error) {
      setState({ kind: "error", error });
    }
  }

  if (!token) {
    return (
      <Alert variant="destructive">
        <CircleAlertIcon />
        <AlertDescription>{t("missingToken")}</AlertDescription>
      </Alert>
    );
  }

  if (state.kind === "done") {
    return (
      <div className="flex flex-col gap-5">
        <Alert>
          <CircleCheckIcon />
          <AlertTitle>{t("verify.successTitle")}</AlertTitle>
          <AlertDescription>{t("verify.success")}</AlertDescription>
        </Alert>
        <Link href="/" className={buttonVariants({ size: "lg", className: "w-full" })}>
          {t("verify.continue")}
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {state.kind === "error" && (
        <>
          <FormError error={state.error} />
          <p className="text-sm text-muted-foreground">{t("verify.resendHint")}</p>
        </>
      )}
      <Button size="lg" className="w-full" onClick={verify} disabled={state.kind === "pending"}>
        {state.kind === "pending" && <Spinner data-icon="inline-start" aria-hidden="true" />}
        {t("verify.submit")}
      </Button>
    </div>
  );
}
