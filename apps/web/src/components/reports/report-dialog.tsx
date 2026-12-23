"use client";

import {
  REPORT_DETAILS_MAX_LENGTH,
  REPORT_REASONS_BY_TARGET,
  createReportSchema,
  type ReportReason,
  type ReportTargetType,
} from "@beeana/shared";
import { CircleCheckIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, type ReactElement, type ReactNode } from "react";
import { FormError } from "@/components/forms/form-error";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextAreaField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { apiFetch } from "@/lib/api/client";
import { useValidationMessage } from "@/lib/forms/messages";
import { useApiForm } from "@/lib/forms/use-api-form";

interface ReportDialogProps {
  targetType: ReportTargetType;
  targetId: string;
  /** Phần tử mở hộp thoại (nút chữ, nút icon, mục menu...) */
  trigger: ReactElement;
  children?: ReactNode;
}

/**
 * Báo cáo vi phạm (C7): chọn lý do theo loại nội dung, ghi thêm chi tiết (bắt buộc khi chọn "Lý do khác"),
 * rồi gửi vào hàng đợi của admin. Người gửi không thấy kết quả xử lý.
 */
export function ReportDialog({ targetType, targetId, trigger, children }: ReportDialogProps) {
  const t = useTranslations("Reports");
  const validation = useValidationMessage();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [sent, setSent] = useState(false);

  const form = useApiForm(createReportSchema, async (data) => {
    await apiFetch("/reports", { method: "POST", json: data });
    setSent(true);
  });
  // Lỗi "bắt buộc" mặc định nói "nhập", không hợp với nhóm lựa chọn.
  const reasonError =
    form.fieldErrors.reason && reason === null ? t("reasonRequired") : validation(form.fieldErrors.reason);

  function onOpenChange(next: boolean) {
    if (form.pending) {
      return;
    }
    setOpen(next);
    if (!next) {
      // Mở lại thì là một báo cáo mới
      setReason(null);
      setSent(false);
      form.setError(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger render={trigger}>{children}</DialogTrigger>
      <DialogContent>
        {sent ? (
          <div className="grid gap-4">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <CircleCheckIcon className="size-5 text-primary" aria-hidden="true" />
                {t("sentTitle")}
              </DialogTitle>
              <DialogDescription>{t("sentDescription")}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose render={<Button />}>{t("close")}</DialogClose>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={form.onSubmit} noValidate className="grid gap-4">
            <DialogHeader>
              <DialogTitle>{t(`title.${targetType}`)}</DialogTitle>
              <DialogDescription>{t("description")}</DialogDescription>
            </DialogHeader>
            <input type="hidden" name="targetType" value={targetType} />
            <input type="hidden" name="targetId" value={targetId} />
            <input type="hidden" name="reason" value={reason ?? ""} />
            <FormError error={form.error} />
            <fieldset
              className="grid gap-2"
              aria-describedby={reasonError ? `${id}-reason-error` : undefined}
            >
              <legend className="mb-2 text-sm font-medium">{t("reasonLabel")}</legend>
              <RadioGroup
                value={reason}
                onValueChange={(value) => setReason(value as ReportReason)}
                aria-invalid={reasonError ? true : undefined}
                className="gap-2"
              >
                {REPORT_REASONS_BY_TARGET[targetType].map((value) => (
                  <Label
                    key={value}
                    className="flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 font-normal has-data-checked:border-foreground has-data-checked:bg-muted"
                  >
                    <RadioGroupItem value={value} />
                    {t(`reasons.${value}`)}
                  </Label>
                ))}
              </RadioGroup>
              {reasonError && (
                <p id={`${id}-reason-error`} role="alert" className="text-sm text-destructive">
                  {reasonError}
                </p>
              )}
            </fieldset>
            <TextAreaField
              name="details"
              rows={3}
              maxLength={REPORT_DETAILS_MAX_LENGTH}
              label={reason === "OTHER" ? t("detailsRequired") : t("detailsOptional")}
              error={form.fieldErrors.details}
            />
            <DialogFooter>
              <DialogClose render={<Button variant="outline" disabled={form.pending} />}>
                {t("cancel")}
              </DialogClose>
              <SubmitButton pending={form.pending}>{t("submit")}</SubmitButton>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
