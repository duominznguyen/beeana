"use client";

import { BOOKING_REASON_MAX_LENGTH, ErrorCode, declineBookingSchema } from "@beeana/shared";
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

/** Trạng thái đã đổi ở nơi khác (yêu cầu vừa hết hạn, khách vừa rút, đã qua giờ nhận phòng): tải lại trang */
const STALE = new Set<string>([ErrorCode.BOOKING_STATUS_CONFLICT, ErrorCode.BOOKING_CANCEL_CLOSED]);

type Action = "accept" | "decline" | "cancel";

interface ReservationActionsProps {
  id: string;
  canRespond: boolean;
  canCancel: boolean;
  guestName: string;
  /** Tổng tiền đã định dạng, để nói rõ số tiền bị thu hoặc hoàn */
  total: string;
}

/** Chủ nhà trả lời yêu cầu (chấp nhận / từ chối) hoặc hủy đặt phòng đã xác nhận */
export function ReservationActions({ id, canRespond, canCancel, guestName, total }: ReservationActionsProps) {
  if (!canRespond && !canCancel) {
    return null;
  }
  return (
    <div className="flex flex-wrap gap-2">
      {canRespond && (
        <>
          <ActionDialog id={id} action="accept" values={{ name: guestName, total }} />
          <ActionDialog id={id} action="decline" values={{ name: guestName, total }} withReason />
        </>
      )}
      {canCancel && <ActionDialog id={id} action="cancel" values={{ name: guestName, total }} withReason />}
    </div>
  );
}

function ActionDialog({
  id,
  action,
  values,
  withReason = false,
}: {
  id: string;
  action: Action;
  values: { name: string; total: string };
  withReason?: boolean;
}) {
  const t = useTranslations("HostReservations.actions");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string>();
  const [error, setError] = useState<unknown>(null);
  const [pending, setPending] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const busy = pending || refreshing;

  function changeOpen(next: boolean) {
    setOpen(next);
    if (next) {
      setError(null);
      setReasonError(undefined);
    }
  }

  async function confirm() {
    setError(null);
    let json: unknown;
    if (withReason) {
      // Từ chối và hủy cùng dạng body: { reason }
      const parsed = declineBookingSchema.safeParse({ reason });
      if (!parsed.success) {
        setReasonError(parsed.error.issues[0]?.message);
        return;
      }
      json = parsed.data;
    }
    setReasonError(undefined);
    setPending(true);
    try {
      await apiFetch(`/host/reservations/${id}/${action}`, { method: "POST", json });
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
      <AlertDialogTrigger
        render={
          <Button
            variant={action === "accept" ? "default" : action === "decline" ? "outline" : "destructive"}
          />
        }
      >
        {t(`${action}.trigger`)}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t(`${action}.title`, values)}</AlertDialogTitle>
          <AlertDialogDescription>{t(`${action}.description`, values)}</AlertDialogDescription>
        </AlertDialogHeader>
        {withReason && (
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
        )}
        <FormError error={error} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{t("back")}</AlertDialogCancel>
          <Button variant={action === "accept" ? "default" : "destructive"} onClick={confirm} disabled={busy}>
            {busy && <Spinner data-icon="inline-start" aria-hidden="true" />}
            {t(`${action}.confirm`)}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
