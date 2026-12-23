"use client";

import {
  BOOKING_REASON_MAX_LENGTH,
  ErrorCode,
  cancelBookingSchema,
  type CancellationPreview,
} from "@beeana/shared";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { FormError } from "@/components/forms/form-error";
import { TextAreaField } from "@/components/forms/text-field";
import {
  AlertDialog,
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
import { ApiError, apiFetch } from "@/lib/api/client";
import { usePriceFormat } from "@/lib/format/use-price";
import { RefundSchedule } from "./refund-schedule";

/** Trạng thái đã đổi ở nơi khác (chủ nhà vừa trả lời, đã qua giờ nhận phòng): tải lại trang */
const STALE = new Set<string>([ErrorCode.BOOKING_STATUS_CONFLICT, ErrorCode.BOOKING_CANCEL_CLOSED]);

/**
 * Khách hủy chuyến: mở ra thì hỏi API số tiền được hoàn nếu hủy ngay lúc này.
 * `withdraw`: yêu cầu còn chờ chủ nhà, hủy là rút yêu cầu và nhả khoản giữ.
 */
export function TripCancelDialog({ tripId, withdraw }: { tripId: string; withdraw: boolean }) {
  const t = useTranslations("Trips.cancel");
  const { price } = usePriceFormat();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<CancellationPreview | null>(null);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string>();
  const [error, setError] = useState<unknown>(null);
  const [pending, setPending] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const busy = pending || refreshing;

  function changeOpen(next: boolean) {
    setOpen(next);
    if (next) {
      setPreview(null);
      setError(null);
      setReasonError(undefined);
      apiFetch<CancellationPreview>(`/trips/${tripId}/cancellation-preview`).then(setPreview).catch(setError);
    }
  }

  async function confirm() {
    setError(null);
    const parsed = cancelBookingSchema.safeParse({ reason });
    if (!parsed.success) {
      setReasonError(parsed.error.issues[0]?.message);
      return;
    }
    setReasonError(undefined);
    setPending(true);
    try {
      await apiFetch(`/trips/${tripId}/cancel`, { method: "POST", json: parsed.data });
      startRefresh(() => {
        setOpen(false);
        router.refresh();
      });
    } catch (caught) {
      setError(caught);
      if (caught instanceof ApiError && STALE.has(caught.code)) {
        startRefresh(() => router.refresh());
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={changeOpen}>
      <AlertDialogTrigger render={<Button variant="outline" />}>
        {withdraw ? t("withdrawTrigger") : t("trigger")}
      </AlertDialogTrigger>
      <AlertDialogContent className="sm:max-w-lg">
        <AlertDialogHeader>
          <AlertDialogTitle>{withdraw ? t("withdrawTitle") : t("title")}</AlertDialogTitle>
          <AlertDialogDescription>
            {preview === null
              ? t("loading")
              : preview.kind === "WITHDRAW"
                ? t("withdrawDescription", { total: price(preview.total, preview.currency) })
                : preview.refundAmount === 0
                  ? t("noRefund")
                  : preview.excludesFirstNight
                    ? t("refundExceptFirstNight", {
                        refund: price(preview.refundAmount, preview.currency),
                        total: price(preview.total, preview.currency),
                        percent: preview.refundPercent,
                      })
                    : t("refund", {
                        refund: price(preview.refundAmount, preview.currency),
                        total: price(preview.total, preview.currency),
                        percent: preview.refundPercent,
                      })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {preview?.kind === "CANCEL" && preview.schedule.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium">{t("scheduleTitle")}</p>
            <RefundSchedule schedule={preview.schedule} currency={preview.currency} />
          </div>
        )}
        <TextAreaField
          name="reason"
          rows={3}
          maxLength={BOOKING_REASON_MAX_LENGTH}
          label={t("reason")}
          description={t("reasonHint")}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          error={reasonError}
        />
        <FormError error={error} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{t("keep")}</AlertDialogCancel>
          <Button variant="destructive" onClick={confirm} disabled={busy || preview === null}>
            {busy && <Spinner data-icon="inline-start" aria-hidden="true" />}
            {withdraw ? t("withdrawConfirm") : t("confirm")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
