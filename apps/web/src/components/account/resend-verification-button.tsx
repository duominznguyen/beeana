"use client";

import { ErrorCode } from "@beeana/shared";
import { useRouter } from "next/navigation";
import { useState, type ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { ApiError, apiFetch } from "@/lib/api/client";
import { useErrorMessage } from "@/lib/forms/messages";

type State = { kind: "idle" } | { kind: "pending" } | { kind: "sent" } | { kind: "error"; error: unknown };

/** Gửi lại email xác minh cho người đang đăng nhập */
export function ResendVerificationButton({
  label,
  sentLabel,
  ...props
}: Omit<ComponentProps<typeof Button>, "onClick" | "children"> & { label: string; sentLabel: string }) {
  const router = useRouter();
  const errorMessage = useErrorMessage();
  const [state, setState] = useState<State>({ kind: "idle" });

  async function resend() {
    setState({ kind: "pending" });
    try {
      await apiFetch("/auth/email/verification", { method: "POST" });
      setState({ kind: "sent" });
    } catch (error) {
      if (error instanceof ApiError && error.code === ErrorCode.EMAIL_ALREADY_VERIFIED) {
        // Đã xác minh ở tab khác: tải lại để ẩn lời nhắc
        router.refresh();
        return;
      }
      setState({ kind: "error", error });
    }
  }

  if (state.kind === "sent") {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {sentLabel}
      </p>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <Button {...props} onClick={resend} disabled={state.kind === "pending"}>
        {state.kind === "pending" && <Spinner data-icon="inline-start" aria-hidden="true" />}
        {label}
      </Button>
      {state.kind === "error" && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(state.error)}
        </p>
      )}
    </div>
  );
}
