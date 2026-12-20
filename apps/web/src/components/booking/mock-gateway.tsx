"use client";

import type { CreatedBooking, MockPaymentOutcomeInput, MockPaymentSession } from "@beeana/shared";
import {
  CalendarXIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  ClockIcon,
  FlaskConicalIcon,
  HourglassIcon,
} from "lucide-react";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { FormError } from "@/components/forms/form-error";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import { Link, useRouter } from "@/i18n/navigation";
import { apiFetch } from "@/lib/api/client";
import { dayToDate } from "@/lib/calendar/month";
import { usePriceFormat } from "@/lib/format/use-price";
import { formatCountdown, gatewayView } from "@/lib/payments/mock-gateway";

type Action = MockPaymentOutcomeInput["outcome"] | "cancel" | "retry";

/**
 * Cổng thanh toán giả lập: không có ô nhập thẻ, khách tự chọn kết quả.
 * Thành công thì về trang chuyến đi; thất bại thì thử lại được tới hết giờ giữ chỗ; hủy thì nhả lịch ngay.
 */
export function MockGateway({ initial }: { initial: MockPaymentSession }) {
  const t = useTranslations("MockGateway");
  const format = useFormatter();
  const { price } = usePriceFormat();
  const router = useRouter();
  const now = useNow({ updateInterval: 1000 });
  const [session, setSession] = useState(initial);
  const [busy, setBusy] = useState<Action | null>(null);
  const [error, setError] = useState<unknown>(null);
  const { booking } = session;
  const view = gatewayView(session, now);
  const tripHref = `/trips/${booking.id}`;
  const roomHref = `/rooms/${booking.listingId}?${new URLSearchParams({
    checkIn: booking.checkIn,
    checkOut: booking.checkOut,
    guests: String(booking.guestCount),
  })}`;
  const remaining = booking.expiresAt ? new Date(booking.expiresAt).getTime() - now.getTime() : 0;

  async function reload() {
    try {
      setSession(await apiFetch<MockPaymentSession>(`/payments/mock/${session.id}`));
    } catch {
      // Giữ phiên đang hiện; lỗi đã được báo
    }
  }

  async function run(action: Action, request: () => Promise<void>) {
    setBusy(action);
    setError(null);
    try {
      await request();
    } catch (caught) {
      setError(caught);
      setBusy(null);
      // Trạng thái có thể đã đổi ở nơi khác (hết giờ, tab khác): hiện trạng thái mới nhất
      await reload();
    }
  }

  function complete(outcome: MockPaymentOutcomeInput["outcome"]) {
    void run(outcome, async () => {
      const next = await apiFetch<MockPaymentSession>(`/payments/mock/${session.id}/complete`, {
        method: "POST",
        json: { outcome },
      });
      setSession(next);
      if (next.status === "CAPTURED" || next.status === "AUTHORIZED") {
        // Như cổng thật: thanh toán xong quay về Beeana. Giữ nút ở trạng thái chờ trong lúc chuyển trang
        router.replace(tripHref);
        return;
      }
      setBusy(null);
    });
  }

  function cancel() {
    void run("cancel", async () => {
      setSession(
        await apiFetch<MockPaymentSession>(`/payments/mock/${session.id}/cancel`, { method: "POST" }),
      );
      setBusy(null);
    });
  }

  function retry() {
    void run("retry", async () => {
      const created = await apiFetch<CreatedBooking>(`/bookings/${booking.id}/payment-attempts`, {
        method: "POST",
      });
      router.replace(`/payments/mock/${created.paymentId}`);
    });
  }

  const spinner = (action: Action) => busy === action && <Spinner data-icon="inline-start" />;
  const countdown = (
    <p className="flex items-center gap-2 text-sm text-muted-foreground">
      <ClockIcon className="size-4 shrink-0" aria-hidden="true" />
      <span>
        {t.rich("holdRemaining", {
          remaining: formatCountdown(remaining),
          time: (chunks) => (
            <time className="font-semibold text-foreground tabular-nums" suppressHydrationWarning>
              {chunks}
            </time>
          ),
        })}
      </span>
    </p>
  );

  return (
    <div className="flex flex-col gap-4">
      <h1 className="sr-only">{t("title")}</h1>
      <Alert>
        <FlaskConicalIcon />
        <AlertTitle>{t("noticeTitle")}</AlertTitle>
        <AlertDescription>{t("notice")}</AlertDescription>
      </Alert>

      <section
        aria-labelledby="gateway-amount"
        className="flex flex-col gap-5 rounded-2xl border bg-background p-6 shadow-sm"
      >
        <div className="flex flex-col gap-1">
          <p className="text-sm text-muted-foreground">{t("merchant")}</p>
          <p id="gateway-amount" className="text-3xl font-semibold tabular-nums">
            {price(session.amount, session.currency)}
          </p>
          <p className="text-sm text-muted-foreground">
            {session.intent === "CAPTURE" ? t("intentCapture") : t("intentAuthorize")}
          </p>
        </div>

        <dl className="flex flex-col gap-2 rounded-xl bg-muted/60 p-4 text-sm">
          <Row label={t("bookingCode")}>
            <span className="font-mono">{booking.code}</span>
          </Row>
          <Row label={t("listing")}>{booking.listingTitle}</Row>
          <Row label={t("stay")}>
            {format.dateTimeRange(dayToDate(booking.checkIn), dayToDate(booking.checkOut), {
              day: "numeric",
              month: "short",
              year: "numeric",
              timeZone: "UTC",
            })}
            {" · "}
            {t("guestCount", { count: booking.guestCount })}
          </Row>
        </dl>

        <Separator />

        {view === "open" && (
          <div className="flex flex-col gap-3">
            {countdown}
            <FormError error={error} />
            <Button
              size="lg"
              className="h-12 text-base"
              disabled={busy !== null}
              onClick={() => complete("SUCCESS")}
            >
              {spinner("SUCCESS")}
              {t("succeed")}
            </Button>
            <Button size="lg" variant="outline" disabled={busy !== null} onClick={() => complete("FAILURE")}>
              {spinner("FAILURE")}
              {t("fail")}
            </Button>
            <Button size="lg" variant="ghost" disabled={busy !== null} onClick={cancel}>
              {spinner("cancel")}
              {t("cancel")}
            </Button>
          </div>
        )}

        {view === "failed" && (
          <div className="flex flex-col gap-3">
            <Alert variant="destructive">
              <CircleAlertIcon />
              <AlertTitle>{t("failedTitle")}</AlertTitle>
              <AlertDescription>{t("failed")}</AlertDescription>
            </Alert>
            {countdown}
            <FormError error={error} />
            <Button size="lg" className="h-12 text-base" disabled={busy !== null} onClick={retry}>
              {spinner("retry")}
              {t("retry")}
            </Button>
            <Button size="lg" variant="ghost" disabled={busy !== null} onClick={cancel}>
              {spinner("cancel")}
              {t("cancel")}
            </Button>
          </div>
        )}

        {view === "paid" && (
          <Outcome icon={<CircleCheckIcon className="text-emerald-600" />} title={t("paidTitle")}>
            <p>{t("paid", { code: booking.code })}</p>
            <Link href={tripHref} className={buttonVariants({ size: "lg" })}>
              {t("viewTrip")}
            </Link>
          </Outcome>
        )}

        {view === "authorized" && (
          <Outcome icon={<HourglassIcon className="text-primary" />} title={t("authorizedTitle")}>
            <p>{t("authorized", { code: booking.code })}</p>
            <Link href={tripHref} className={buttonVariants({ size: "lg" })}>
              {t("viewTrip")}
            </Link>
          </Outcome>
        )}

        {view === "expired" && (
          <Outcome
            icon={<CalendarXIcon className="text-muted-foreground" />}
            title={
              session.failureReason === "cancelled"
                ? t("cancelledTitle")
                : session.failureReason === "superseded"
                  ? t("closedTitle")
                  : t("expiredTitle")
            }
          >
            <p>
              {session.failureReason === "cancelled"
                ? t("cancelled")
                : session.failureReason === "superseded"
                  ? t("superseded")
                  : t("expired")}
            </p>
            <FormError error={error} />
            <Link href={roomHref} className={buttonVariants({ size: "lg", variant: "outline" })}>
              {t("rebook")}
            </Link>
          </Outcome>
        )}

        {view === "closed" && (
          <Outcome icon={<CircleAlertIcon className="text-muted-foreground" />} title={t("closedTitle")}>
            <p>{t("closed")}</p>
            <Link href={tripHref} className={buttonVariants({ size: "lg", variant: "outline" })}>
              {t("viewTrip")}
            </Link>
          </Outcome>
        )}
      </section>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}

function Outcome({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 text-center [&>svg]:size-12" role="status">
      {icon}
      <h2 className="text-xl font-semibold">{title}</h2>
      <div className="flex flex-col items-center gap-4 text-sm text-muted-foreground">{children}</div>
    </div>
  );
}
