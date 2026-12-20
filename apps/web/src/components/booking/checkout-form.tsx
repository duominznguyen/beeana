"use client";

import {
  BOOKING_MESSAGE_MAX_LENGTH,
  ErrorCode,
  createBookingSchema,
  identityVerificationPath,
  type BookingPreview,
  type CreatedBooking,
  type ResumeStay,
} from "@beeana/shared";
import { CircleAlertIcon, HourglassIcon, IdCardIcon, MailWarningIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { ResendVerificationButton } from "@/components/account/resend-verification-button";
import { FormError } from "@/components/forms/form-error";
import { TextAreaField } from "@/components/forms/text-field";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { UserAvatar } from "@/components/user-avatar";
import { Link, useRouter } from "@/i18n/navigation";
import { ApiError, apiFetch } from "@/lib/api/client";

/** Lỗi khiến dữ liệu trang đặt đã cũ: tải lại để khách thấy giá hoặc điều kiện mới */
const REFRESH_ON = new Set<string>([
  ErrorCode.BOOKING_PRICE_CHANGED,
  ErrorCode.EMAIL_NOT_VERIFIED,
  ErrorCode.IDENTITY_NOT_VERIFIED,
  ErrorCode.LISTING_DATES_UNAVAILABLE,
]);

interface CheckoutFormProps {
  preview: BookingPreview;
  stay: ResumeStay;
}

/**
 * Bước cuối của trang đặt phòng: lời nhắn cho chủ nhà, điều kiện của khách (email, danh tính)
 * và nút giữ lịch rồi chuyển sang cổng thanh toán.
 */
export function CheckoutForm({ preview, stay }: CheckoutFormProps) {
  const t = useTranslations("Checkout");
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [messageError, setMessageError] = useState<string>();
  const [error, setError] = useState<unknown>(null);
  const [pending, setPending] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const { guest, host, mode } = preview;
  const isRequest = mode === "REQUEST";
  const blocked = !guest.emailVerified || !guest.identityVerified;

  async function submit() {
    setError(null);
    setMessageError(undefined);
    const parsed = createBookingSchema.safeParse({ ...stay, message, expectedTotal: preview.quote.total });
    if (!parsed.success) {
      setMessageError(parsed.error.issues[0]?.message);
      return;
    }
    if (isRequest && parsed.data.message === null) {
      setMessageError("required");
      return;
    }
    setPending(true);
    try {
      const created = await apiFetch<CreatedBooking>("/bookings", { method: "POST", json: parsed.data });
      // Giữ trạng thái chờ trong lúc chuyển trang để không bấm được lần nữa
      router.push(`/payments/mock/${created.paymentId}`);
    } catch (caught) {
      setPending(false);
      if (caught instanceof ApiError) {
        const issue = caught.issues?.find((candidate) => candidate.path === "message");
        if (issue || caught.code === ErrorCode.BOOKING_MESSAGE_REQUIRED) {
          setMessageError(issue?.message ?? "required");
          return;
        }
        if (REFRESH_ON.has(caught.code)) {
          startRefresh(() => router.refresh());
        }
      }
      setError(caught);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <UserAvatar user={host} className="size-10" />
          <div className="flex flex-col">
            <h2 className="text-lg font-semibold">{t("messageTitle", { name: host.firstName })}</h2>
            <p className="text-sm text-muted-foreground">
              {isRequest ? t("messageRequired") : t("messageOptional")}
            </p>
          </div>
        </div>
        <TextAreaField
          name="message"
          label={<span className="sr-only">{t("messageLabel")}</span>}
          placeholder={t("messagePlaceholder")}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          maxLength={BOOKING_MESSAGE_MAX_LENGTH}
          rows={5}
          required={isRequest}
          error={messageError}
          description={t("messageCount", { count: message.length, max: BOOKING_MESSAGE_MAX_LENGTH })}
        />
      </section>

      {!guest.emailVerified && (
        <Alert>
          <MailWarningIcon />
          <AlertTitle>{t("emailTitle")}</AlertTitle>
          <AlertDescription>{t("emailDescription")}</AlertDescription>
          <div className="col-start-2 mt-2">
            <ResendVerificationButton
              variant="outline"
              size="sm"
              label={t("emailResend")}
              sentLabel={t("emailSent")}
            />
          </div>
        </Alert>
      )}
      {!guest.identityVerified && <IdentityNotice preview={preview} stay={stay} />}

      <FormError error={error} />

      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">
          {isRequest
            ? t("requestNote", { hours: preview.requestResponseHours, minutes: preview.paymentWindowMinutes })
            : t("instantNote", { minutes: preview.paymentWindowMinutes })}
        </p>
        <Button
          size="lg"
          className="h-12 w-full text-base sm:w-fit sm:px-8"
          disabled={blocked || pending || refreshing}
          onClick={submit}
        >
          {(pending || refreshing) && <Spinner data-icon="inline-start" />}
          {isRequest ? t("submitRequest") : t("submitInstant")}
        </Button>
        {blocked && <p className="text-sm text-muted-foreground">{t("blockedHint")}</p>}
      </div>
    </div>
  );
}

/** Khách chưa xác minh danh tính: gửi hồ sơ (kèm kỳ ở để duyệt xong quay lại đây), chờ duyệt, hoặc gửi lại */
function IdentityNotice({ preview, stay }: CheckoutFormProps) {
  const t = useTranslations("Checkout");
  const { identityStatus, identityRejectionReason } = preview.guest;
  const verifyLink = (label: string) => (
    <Link
      href={identityVerificationPath(stay)}
      className={buttonVariants({ variant: "outline", size: "sm" })}
    >
      {label}
    </Link>
  );

  if (identityStatus === "PENDING") {
    return (
      <Alert>
        <HourglassIcon />
        <AlertTitle>{t("identityPendingTitle")}</AlertTitle>
        <AlertDescription>{t("identityPending")}</AlertDescription>
      </Alert>
    );
  }
  if (identityStatus === "REJECTED") {
    return (
      <Alert variant="destructive">
        <CircleAlertIcon />
        <AlertTitle>{t("identityRejectedTitle")}</AlertTitle>
        <AlertDescription>
          {identityRejectionReason
            ? t("identityRejected", { reason: identityRejectionReason })
            : t("identityRejectedNoReason")}
        </AlertDescription>
        <div className="col-start-2 mt-2">{verifyLink(t("identityResubmit"))}</div>
      </Alert>
    );
  }
  return (
    <Alert>
      <IdCardIcon />
      <AlertTitle>{t("identityTitle")}</AlertTitle>
      <AlertDescription>{t("identityDescription")}</AlertDescription>
      <div className="col-start-2 mt-2">{verifyLink(t("identityVerify"))}</div>
    </Alert>
  );
}
