"use client";

import { listingModerationSchema } from "@beeana/shared";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { FormError } from "@/components/forms/form-error";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextAreaField } from "@/components/forms/text-field";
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
import { useRouter } from "@/i18n/navigation";
import { apiFetch } from "@/lib/api/client";
import { useApiForm } from "@/lib/forms/use-api-form";

interface DialogText {
  trigger: string;
  title: string;
  description: string;
  confirm: string;
  /** Ghi chú dưới ô lý do (mặc định: người dùng sẽ thấy lý do) */
  reasonHint?: string;
}

/**
 * Đóng hộp thoại rồi tải lại dữ liệu trang (trạng thái, lịch sử), hoặc chuyển sang `redirectTo`
 * khi không nên tải lại trang hiện tại (vd hồ sơ danh tính: tải lại là thêm một lượt xem ảnh).
 */
function useRefreshAfter(setOpen: (open: boolean) => void, redirectTo?: string) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  return {
    refreshing,
    done: () =>
      startRefresh(() => {
        setOpen(false);
        if (redirectTo) {
          router.push(redirectTo);
        } else {
          router.refresh();
        }
      }),
  };
}

interface ActionDialogProps {
  endpoint: string;
  text: DialogText;
  /** Trang chuyển tới sau khi thành công, mặc định tải lại trang hiện tại */
  redirectTo?: string;
}

/** Xác nhận một thao tác không cần nhập gì (duyệt, gỡ ẩn...) */
export function ConfirmActionDialog({
  endpoint,
  text,
  redirectTo,
  variant = "default",
}: ActionDialogProps & { variant?: "default" | "outline" }) {
  const t = useTranslations("Admin.actions");
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const { refreshing, done } = useRefreshAfter(setOpen, redirectTo);
  const busy = pending || refreshing;

  async function run() {
    setPending(true);
    setError(null);
    try {
      await apiFetch(endpoint, { method: "POST" });
      done();
    } catch (caught) {
      setError(caught);
    } finally {
      setPending(false);
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={<Button variant={variant} />}>{text.trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{text.title}</AlertDialogTitle>
          <AlertDialogDescription>{text.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <FormError error={error} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{t("cancel")}</AlertDialogCancel>
          <AlertDialogAction onClick={run} disabled={busy}>
            {busy && <Spinner data-icon="inline-start" aria-hidden="true" />}
            {text.confirm}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Thao tác cần lý do, lý do được hiện cho người dùng (từ chối, ẩn...) */
export function ReasonActionDialog({ endpoint, text, redirectTo }: ActionDialogProps) {
  const t = useTranslations("Admin.actions");
  const [open, setOpen] = useState(false);
  const { refreshing, done } = useRefreshAfter(setOpen, redirectTo);

  const form = useApiForm(listingModerationSchema, async (data) => {
    await apiFetch(endpoint, { method: "POST", json: data });
    done();
  });

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={<Button variant="destructive" />}>{text.trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <form onSubmit={form.onSubmit} noValidate className="grid gap-4">
          <AlertDialogHeader>
            <AlertDialogTitle>{text.title}</AlertDialogTitle>
            <AlertDialogDescription>{text.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <FormError error={form.error} />
          <TextAreaField
            name="reason"
            rows={4}
            maxLength={1000}
            label={t("reason")}
            description={text.reasonHint ?? t("reasonShownToUser")}
            error={form.fieldErrors.reason}
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={form.pending || refreshing}>{t("cancel")}</AlertDialogCancel>
            <SubmitButton variant="destructive" pending={form.pending || refreshing}>
              {text.confirm}
            </SubmitButton>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
