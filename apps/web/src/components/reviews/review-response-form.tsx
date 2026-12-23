"use client";

import { ErrorCode, REVIEW_RESPONSE_MAX_LENGTH, reviewResponseSchema } from "@beeana/shared";
import { MessageSquareReplyIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { FormError } from "@/components/forms/form-error";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextAreaField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { ApiError, apiFetch } from "@/lib/api/client";
import { useApiForm } from "@/lib/forms/use-api-form";

/** Host trả lời công khai dưới bài khách viết, một lần, không sửa được */
export function ReviewResponseForm({ reviewId, guestName }: { reviewId: string; guestName: string }) {
  const t = useTranslations("Reviews.response");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const { onSubmit, fieldErrors, error, pending } = useApiForm(reviewResponseSchema, async (data) => {
    try {
      await apiFetch(`/host/reviews/${reviewId}/response`, { method: "POST", json: data });
    } catch (caught) {
      // Đã trả lời ở tab khác: tải lại để hiện câu trả lời đó
      if (caught instanceof ApiError && caught.code === ErrorCode.REVIEW_RESPONSE_EXISTS) {
        startRefresh(() => router.refresh());
      }
      throw caught;
    }
    startRefresh(() => router.refresh());
  });

  if (!open) {
    return (
      <div>
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
          <MessageSquareReplyIcon data-icon="inline-start" aria-hidden="true" />
          {t("open")}
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
      <TextAreaField
        name="response"
        label={t("label", { name: guestName })}
        description={t("hint")}
        rows={4}
        maxLength={REVIEW_RESPONSE_MAX_LENGTH}
        error={fieldErrors.response}
        autoFocus
      />
      <FormError error={error} />
      <div className="flex flex-wrap gap-2">
        <SubmitButton pending={pending || refreshing} size="sm">
          {t("submit")}
        </SubmitButton>
        <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}
