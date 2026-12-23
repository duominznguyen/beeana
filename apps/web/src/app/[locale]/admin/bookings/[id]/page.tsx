import type { AdminBookingDetail, BookingPartyDto, PaymentDto } from "@beeana/shared";
import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense, type ReactNode } from "react";
import { AuditHistory } from "@/components/admin/audit-history";
import { BookingStatusBadge } from "@/components/booking/booking-status-badge";
import { PriceBreakdown, PriceRow } from "@/components/booking/price-breakdown";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { dayToDate } from "@/lib/calendar/month";
import { fetchOrNotFound } from "@/lib/listings/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("adminBookings") };
}

type Params = PageProps<"/[locale]/admin/bookings/[id]">["params"];

/** Lý do thất bại do Beeana ghi (mã), có bản dịch; mã lạ thì hiện nguyên văn */
const FAILURE_REASONS = ["card_declined", "expired", "cancelled", "superseded"] as const;
/** Booking có khoản chi cho chủ nhà (khi tới hạn): đã xác nhận, đã ở, hoặc khách hủy mà chủ nhà vẫn được giữ một phần */
const PAYABLE_STATUSES = new Set<string>(["CONFIRMED", "COMPLETED", "CANCELLED_BY_GUEST"]);

export default async function AdminBookingPage({ params }: { params: Params }) {
  const t = await getTranslations("AdminBookings");

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/admin/bookings"
        className="flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" aria-hidden="true" />
        {t("back")}
      </Link>
      <Suspense
        fallback={
          <div className="flex flex-col gap-6" aria-hidden="true">
            <Skeleton className="h-9 w-72" />
            <Skeleton className="h-72 rounded-xl" />
            <Skeleton className="h-56 rounded-xl" />
          </div>
        }
      >
        <BookingDetail params={params} />
      </Suspense>
    </div>
  );
}

async function BookingDetail({ params }: { params: Params }) {
  const { id } = await params;
  const [booking, t, format] = await Promise.all([
    fetchOrNotFound<AdminBookingDetail>(`/admin/bookings/${encodeURIComponent(id)}`),
    getTranslations(),
    getFormatter(),
  ]);
  const { price } = booking;
  const money = (value: number) => format.number(value, { style: "currency", currency: price.currency });
  const when = (iso: string | null) =>
    iso ? format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" }) : null;
  const feePercent = format.number(booking.hostFeeBps / 10_000, {
    style: "percent",
    maximumFractionDigits: 2,
  });
  const name = (party: BookingPartyDto) =>
    t("Common.fullName", { firstName: party.firstName, lastName: party.lastName });
  const timeline: [string, string | null][] = [
    [t("AdminBookings.createdAt"), when(booking.createdAt)],
    [t("AdminBookings.submittedAt"), when(booking.submittedAt)],
    [t("AdminBookings.expiresAt"), when(booking.expiresAt)],
    [t("AdminBookings.confirmedAt"), when(booking.confirmedAt)],
    [t("AdminBookings.declinedAt"), when(booking.declinedAt)],
    [t("AdminBookings.cancelledAt"), when(booking.cancelledAt)],
    [t("AdminBookings.completedAt"), when(booking.completedAt)],
  ];

  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="font-mono text-2xl font-semibold">{booking.code}</h1>
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <BookingStatusBadge status={booking.status} />
          <Badge variant="outline">
            {booking.instantBook ? t("HostReservations.instantBook") : t("HostReservations.requestToBook")}
          </Badge>
          <Link href={`/admin/listings/${booking.listing.id}`} className="hover:underline">
            {booking.listing.title}
          </Link>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("AdminBookings.stayTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 text-sm">
            <dl className="grid gap-3 sm:grid-cols-2">
              <Field label={t("AdminBookings.stay")}>
                {format.dateTimeRange(dayToDate(booking.checkIn), dayToDate(booking.checkOut), {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                  timeZone: "UTC",
                })}{" "}
                · {t("HostReservations.nights", { count: booking.nights })}
              </Field>
              <Field label={t("AdminBookings.guests")}>
                {t("HostReservations.guestCount", { count: booking.guestCount })}
              </Field>
              <Field label={t("AdminBookings.cancellation")}>
                {t(`Listing.cancellation.${booking.cancellationPolicy}`)}
              </Field>
              <Field label={t("AdminBookings.guest")}>
                <Party party={booking.guest} name={name(booking.guest)} />
              </Field>
              <Field label={t("AdminBookings.host")}>
                <Party party={booking.host} name={name(booking.host)} />
              </Field>
            </dl>
            {(booking.guestMessage || booking.cancellationReason) && (
              <dl className="flex flex-col gap-3">
                {booking.guestMessage && (
                  <Field label={t("AdminBookings.guestMessage")}>
                    <span className="whitespace-pre-line">{booking.guestMessage}</span>
                  </Field>
                )}
                {booking.cancellationReason && (
                  <Field label={t("AdminBookings.reason")}>{booking.cancellationReason}</Field>
                )}
              </dl>
            )}
            <Separator />
            <dl className="grid gap-2 sm:grid-cols-2">
              {timeline
                .filter(([, value]) => value !== null)
                .map(([label, value]) => (
                  <Field key={label} label={label}>
                    {value}
                  </Field>
                ))}
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("AdminBookings.moneyTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <PriceBreakdown
              currency={price.currency}
              nightlyRates={price.nightlyRates}
              discount={price.discount}
              total={price.total}
            >
              <Separator className="my-2" />
              <PriceRow label={t("AdminBookings.refunded")} value={money(price.refundAmount)} />
              <PriceRow
                label={t("AdminBookings.hostFee", { percent: feePercent })}
                value={money(booking.hostFeeAmount)}
              />
              <PriceRow
                className="font-semibold"
                label={t("AdminBookings.hostPayout")}
                value={money(booking.hostPayout)}
              />
            </PriceBreakdown>
            {booking.payout ? (
              <p className="text-sm text-muted-foreground">
                {booking.payout.paidAt
                  ? t("AdminBookings.payoutPaid", {
                      amount: money(booking.payout.amount),
                      date: when(booking.payout.paidAt) ?? "—",
                    })
                  : t("AdminBookings.payoutHeld", {
                      amount: money(booking.payout.amount),
                      date: when(booking.payout.scheduledAt) ?? "—",
                    })}
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                {booking.hostPayout > 0 && PAYABLE_STATUSES.has(booking.status)
                  ? t("AdminBookings.payoutNotDue")
                  : t("AdminBookings.noPayout")}
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("AdminBookings.paymentsTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          {booking.payments.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("AdminBookings.noPayments")}</p>
          ) : (
            <ol className="flex flex-col gap-4">
              {booking.payments.map((payment) => (
                <Payment key={payment.id} payment={payment} />
              ))}
            </ol>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("AdminBookings.historyTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <AuditHistory entries={booking.history} />
        </CardContent>
      </Card>
    </>
  );
}

/** Một lần thanh toán: trạng thái, mã giao dịch của cổng, các mốc, tiền hoàn */
async function Payment({ payment }: { payment: PaymentDto }) {
  const [t, format] = await Promise.all([getTranslations("AdminBookings"), getFormatter()]);
  const money = (value: number) => format.number(value, { style: "currency", currency: payment.currency });
  const when = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" });
  const reason = payment.failureReason;
  const steps = (
    [
      ["authorizedAt", payment.authorizedAt],
      ["capturedAt", payment.capturedAt],
      ["voidedAt", payment.voidedAt],
      ["failedAt", payment.failedAt],
    ] as const
  ).filter(([, value]) => value !== null);

  return (
    <li className="flex flex-col gap-2 rounded-lg border p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <Badge variant={payment.status === "FAILED" ? "destructive" : "secondary"}>
            {t(`paymentStatus.${payment.status}`)}
          </Badge>
          <span className="font-medium tabular-nums">{money(payment.amount)}</span>
        </span>
        <span className="text-muted-foreground">
          {payment.provider}
          {payment.providerRef && <span className="font-mono"> · {payment.providerRef}</span>}
        </span>
      </div>
      <p className="text-muted-foreground">
        {[
          t("paymentCreated", { date: when(payment.createdAt) }),
          ...steps.map(([key, value]) => t(`paymentStep.${key}`, { date: when(value!) })),
        ].join(" · ")}
      </p>
      {reason && (
        <p className="text-destructive">
          {(FAILURE_REASONS as readonly string[]).includes(reason)
            ? t(`failureReason.${reason as (typeof FAILURE_REASONS)[number]}`)
            : reason}
        </p>
      )}
      {payment.refunds.map((refund) => (
        <p key={refund.id} className="text-emerald-700 dark:text-emerald-400">
          {t("refundLine", {
            amount: money(refund.amount),
            status: t(`refundStatus.${refund.status}`),
            date: when(refund.processedAt ?? refund.createdAt),
          })}
          {refund.providerRef && (
            <span className="font-mono text-muted-foreground"> · {refund.providerRef}</span>
          )}
        </p>
      ))}
    </li>
  );
}

function Party({ party, name }: { party: BookingPartyDto; name: string }) {
  return (
    <Link href={`/admin/users/${party.id}`} className="flex flex-col hover:underline">
      <span>{name}</span>
      <span className="text-muted-foreground">{party.email}</span>
    </Link>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="font-medium">{label}</dt>
      <dd className="text-muted-foreground">{children}</dd>
    </div>
  );
}
