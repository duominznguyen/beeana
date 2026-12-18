"use client";

import {
  ErrorCode,
  AVATAR_CONTENT_TYPES,
  avatarUploadRequestSchema,
  type AvatarUploadTicket,
} from "@beeana/shared";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type ChangeEvent } from "react";
import { FormError } from "@/components/forms/form-error";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { UserAvatar } from "@/components/user-avatar";
import { ApiError, apiFetch } from "@/lib/api/client";
import { useValidationMessage, VALIDATION_VALUES } from "@/lib/forms/messages";

interface AvatarUploaderProps {
  user: { firstName: string; avatarUrl: string | null };
}

/**
 * Ảnh đi thẳng từ trình duyệt lên kho file bằng URL ký sẵn (API không nhận file):
 * xin URL → PUT ảnh → báo key cho API để gắn vào hồ sơ.
 */
export function AvatarUploader({ user }: AvatarUploaderProps) {
  const t = useTranslations("Account.avatar");
  const validationMessage = useValidationMessage();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [action, setAction] = useState<"upload" | "remove" | null>(null);
  const [refreshing, startRefresh] = useTransition();
  const [error, setError] = useState<unknown>(null);
  const [invalidFile, setInvalidFile] = useState<string>();
  const busy = action !== null || refreshing;

  async function run(kind: "upload" | "remove", task: () => Promise<unknown>) {
    setAction(kind);
    setError(null);
    setInvalidFile(undefined);
    try {
      await task();
      startRefresh(() => router.refresh());
    } catch (caught) {
      setError(caught instanceof ApiError ? caught : new ApiError(0, ErrorCode.UPLOAD_INVALID, String(caught)));
    } finally {
      setAction(null);
    }
  }

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    const parsed = avatarUploadRequestSchema.safeParse({ contentType: file.type, size: file.size });
    if (!parsed.success) {
      setError(null);
      setInvalidFile(parsed.error.issues[0]?.message);
      return;
    }

    void run("upload", async () => {
      const ticket = await apiFetch<AvatarUploadTicket>("/me/avatar/upload", {
        method: "POST",
        json: parsed.data,
      });
      const uploaded = await fetch(ticket.url, { method: ticket.method, headers: ticket.headers, body: file });
      if (!uploaded.ok) {
        throw new ApiError(uploaded.status, ErrorCode.UPLOAD_INVALID, "Upload to storage failed");
      }
      await apiFetch("/me/avatar", { method: "PUT", json: { key: ticket.key } });
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-4">
        <UserAvatar user={user} className="size-20 text-2xl" />
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={busy} onClick={() => inputRef.current?.click()}>
              {action === "upload" && <Spinner data-icon="inline-start" aria-hidden="true" />}
              {user.avatarUrl ? t("change") : t("upload")}
            </Button>
            {user.avatarUrl && (
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => run("remove", () => apiFetch("/me/avatar", { method: "DELETE" }))}
              >
                {action === "remove" && <Spinner data-icon="inline-start" aria-hidden="true" />}
                {t("remove")}
              </Button>
            )}
          </div>
          <p className="text-sm text-muted-foreground">{t("hint", VALIDATION_VALUES)}</p>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={AVATAR_CONTENT_TYPES.join(",")}
          className="sr-only"
          tabIndex={-1}
          aria-label={t("label")}
          onChange={onFileChange}
        />
      </div>
      {invalidFile && (
        <p role="alert" className="text-sm text-destructive">
          {validationMessage(invalidFile)}
        </p>
      )}
      <FormError error={error} />
    </div>
  );
}
