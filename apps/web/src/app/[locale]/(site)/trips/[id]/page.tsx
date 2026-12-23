import type { TripDetail } from "@beeana/shared";
import {
  ArrowLeftIcon,
  AwardIcon,
  BadgeCheckIcon,
  CalendarCheckIcon,
  CalendarXIcon,
  CircleAlertIcon,
  CreditCardIcon,
  HourglassIcon,
  ImageIcon,
  KeyRoundIcon,
  MapPinIcon,
  MessageCircleIcon,
} from "lucide-react";
import type { Metadata } from "next";
import { notFound, unstable_rethrow } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense, type ReactNode } from "react";
import { BookingStatusBadge } from "@/components/booking/booking-status-badge";
import { PriceBreakdown, PriceRow } from "@/components/booking/price-breakdown";
import { TripCancelDialog } from "@/components/booking/trip-cancel-dialog";
import { CancellationRuleText } from "@/components/listing/cancellation-rule-text";
import { LocationSection } from "@/components/listing/location-section";
import { BookingReviewSection } from "@/components/reviews/booking-review-section";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { UserAvatar } from "@/components/user-avatar";
import { Link } from "@/i18n/navigation";
import { ApiError } from "@/lib/api/client";
import { serverApiFetch } from "@/lib/api/server";
import { requireUser } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("trip"), robots: { index: false } };
}

type TripPageProps = PageProps<"/[locale]/trips/[id]">;

/** Chi tiết một chuyến đi của khách: trạng thái, địa chỉ chính xác khi đã xác nhận, tiền, hủy */
export default async function TripPage({ params }: TripPageProps) {
  const t = await getTranslations("Trips");

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
      <Link
        href="/trips"
        className="flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" aria-hidden="true" />
        {t("backToTrips")}
      </Link>
      <Suspense fallback={<TripSkeleton />}>
        <Trip params={params} />
      </Suspense>
    </div>
  );
}

async function Trip({ params }: Pick<TripPageProps, "params">) {
  const { id } = await params;
  await requireUser(`/trips/${id}`);
  let trip: TripDetail;
  try {
    trip = await serverApiFetch<TripDetail>(`/trips/${encodeURIComponent(id)}`);
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof ApiError && (error.status === 400 || error.status === 404)) {
      notFound();
    }
    throw error;
  }

  const [t, tListing, tPage, format] = await Promise.all([
    getTranslations("Trips"),
    getTranslations("Listing"),
    getTranslations("ListingPage"),
    getFormatter(),
  ]);
  const { listing, host, price, money, address } = trip;
  const currency = price.currency;
  const instant = (iso: string) =>
    format.dateTime(new Date(iso), {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  const amount = (value: number) => format.number(value, { style: "currency", currency });
  const place = [listing.ward, listing.province].filter(Boolean).join(", ");
  /** Địa chỉ chính xác chỉ hiện khi đã xác nhận: chỉ báo trước cho booking còn có thể được xác nhận */
  const awaitingConfirmation = trip.status === "AWAITING_PAYMENT" || trip.status === "PENDING_HOST_APPROVAL";

  return (
    <article className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">{listing.title}</h1>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <BookingStatusBadge status={trip.status} />
          <span>
            {t("code")} <span className="font-mono text-foreground">{trip.code}</span>
          </span>
        </p>
      </header>

      <StatusNotice trip={trip} />

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-16">
        <div className="flex flex-col gap-8">
          {trip.review.status !== "NOT_YET" && (
            <>
              <BookingReviewSection
                audience="guest"
                bookingId={trip.id}
                state={trip.review}
                counterpartName={host.firstName}
              />
              <Separator />
            </>
          )}
          <Section title={t("details")}>
            <dl className="grid gap-4 sm:grid-cols-3">
              <Detail label={t("checkIn")}>{instant(trip.checkInAt)}</Detail>
              <Detail label={t("checkOut")}>{instant(trip.checkOutAt)}</Detail>
              <Detail label={t("guests")}>{t("guestCount", { count: trip.guestCount })}</Detail>
            </dl>
          </Section>

          <Separator />
          <Section title={t("whereTitle")}>
            {address ? (
              <>
                <p className="flex items-start gap-2">
                  <MapPinIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  {address.formattedAddress}
                </p>
                <LocationSection position={address.position} exact />
                <div className="flex flex-col gap-2 rounded-xl bg-muted/60 p-4">
                  <h3 className="flex items-center gap-2 font-medium">
                    <KeyRoundIcon className="size-4" aria-hidden="true" />
                    {t("instructionsTitle")}
                  </h3>
                  <p className="whitespace-pre-line text-sm text-muted-foreground">
                    {address.checkInInstructions ?? t("noInstructions")}
                  </p>
                </div>
              </>
            ) : (
              <>
                <p className="flex items-start gap-2">
                  <MapPinIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  {place}
                </p>
                {awaitingConfirmation && <p className="text-sm text-muted-foreground">{t("addressHidden")}</p>}
              </>
            )}
          </Section>

          <Separator />
          <Section title={t("rulesTitle")}>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
              <li>
                {listing.checkInStartTime
                  ? listing.checkInEndTime
                    ? tPage("checkInWindow", { start: listing.checkInStartTime, end: listing.checkInEndTime })
                    : tPage("checkInFrom", { start: listing.checkInStartTime })
                  : tPage("checkInFlexible")}
              </li>
              {listing.checkOutTime && <li>{tPage("checkOut", { time: listing.checkOutTime })}</li>}
              <li>{listing.petsAllowed ? tPage("petsAllowed") : tPage("petsNotAllowed")}</li>
              <li>{listing.smokingAllowed ? tPage("smokingAllowed") : tPage("smokingNotAllowed")}</li>
              <li>{listing.eventsAllowed ? tPage("eventsAllowed") : tPage("eventsNotAllowed")}</li>
            </ul>
            {listing.additionalRules && (
              <p className="whitespace-pre-line text-sm text-muted-foreground">{listing.additionalRules}</p>
            )}
          </Section>

          <Separator />
          <Section title={t("hostTitle")}>
            <Link
              href={`/users/${host.id}`}
              className="flex w-fit items-center gap-4 rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <UserAvatar user={host} className="size-12 text-lg" />
              <span className="flex flex-col gap-1">
                <span className="font-semibold">{tPage("hostedBy", { name: host.firstName })}</span>
                <span className="flex flex-wrap gap-2">
                  {host.isSuperhost && (
                    <Badge>
                      <AwardIcon data-icon="inline-start" />
                      {tPage("superhost")}
                    </Badge>
                  )}
                  {host.identityVerified && (
                    <Badge variant="secondary">
                      <BadgeCheckIcon data-icon="inline-start" />
                      {tPage("identityVerified")}
                    </Badge>
                  )}
                </span>
              </span>
            </Link>
            {trip.conversationId && (
              <Link
                href={`/messages/${trip.conversationId}`}
                className={buttonVariants({ variant: "outline", className: "w-fit" })}
              >
                <MessageCircleIcon data-icon="inline-start" aria-hidden="true" />
                {t("messageHost")}
              </Link>
            )}
            {trip.guestMessage && (
              <div className="flex flex-col gap-1">
                <h3 className="text-sm font-medium">{t("yourMessage")}</h3>
                <p className="whitespace-pre-line rounded-xl border p-4 text-sm">{trip.guestMessage}</p>
              </div>
            )}
          </Section>

          <Separator />
          <Section title={t("cancellationTitle")}>
            <p className="text-sm">
              <span className="font-medium">{tListing(`cancellation.${trip.cancellationPolicy}`)}. </span>
              <span className="text-muted-foreground">
                <CancellationRuleText rule={trip.cancellationRule} />
              </span>
            </p>
            {trip.canCancel ? (
              <div>
                <TripCancelDialog tripId={trip.id} withdraw={trip.status === "PENDING_HOST_APPROVAL"} />
              </div>
            ) : (
              trip.status === "CONFIRMED" && (
                <p className="text-sm text-muted-foreground">{t("cancelClosed")}</p>
              )
            )}
          </Section>
        </div>

        <aside>
          <div className="flex flex-col gap-5 rounded-2xl border p-6 lg:sticky lg:top-24">
            <Link
              href={`/rooms/${listing.id}`}
              className="flex gap-4 rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <span className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted text-muted-foreground">
                {listing.coverPhotoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- ảnh từ kho file
                  <img src={listing.coverPhotoUrl} alt="" className="size-full object-cover" />
                ) : (
                  <ImageIcon className="size-6" aria-hidden="true" />
                )}
              </span>
              <span className="flex min-w-0 flex-col gap-1">
                <span className="line-clamp-2 font-medium">{listing.title}</span>
                <span className="text-sm text-muted-foreground">
                  {tListing(`roomType.${listing.roomType}`)} · {place}
                </span>
              </span>
            </Link>
            <Separator />
            <h2 className="text-lg font-semibold">{t("priceTitle")}</h2>
            <PriceBreakdown
              currency={currency}
              nightlyRates={price.nightlyRates}
              discount={price.discount}
              total={price.total}
            >
              {(money.paid > 0 || money.held > 0 || money.refunded > 0) && <Separator className="my-2" />}
              {money.paid > 0 && <PriceRow label={t("paid")} value={amount(money.paid)} />}
              {money.held > 0 && <PriceRow label={t("held")} value={amount(money.held)} />}
              {money.refunded > 0 && (
                <PriceRow
                  className="text-emerald-700 dark:text-emerald-400"
                  label={t("refunded")}
                  value={amount(money.refunded)}
                />
              )}
            </PriceBreakdown>
            {money.held > 0 && <p className="text-xs text-muted-foreground">{t("heldHint")}</p>}
          </div>
        </aside>
      </div>
    </article>
  );
}

/** Lời nhắn theo trạng thái: còn phải làm gì, hoặc chuyện gì đã xảy ra với tiền */
async function StatusNotice({ trip }: { trip: TripDetail }) {
  const [t, format] = await Promise.all([getTranslations("Trips.notice"), getFormatter()]);
  const when = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" });
  const amount = (value: number) =>
    format.number(value, { style: "currency", currency: trip.price.currency });
  const host = trip.host.firstName;

  switch (trip.status) {
    case "AWAITING_PAYMENT":
      if (trip.pendingPaymentId && trip.expiresAt) {
        return (
          <Notice icon={<CreditCardIcon />} title={t("awaitingPaymentTitle")}>
            <p>{t("awaitingPayment", { deadline: when(trip.expiresAt) })}</p>
            <Link href={`/payments/mock/${trip.pendingPaymentId}`} className={buttonVariants({ size: "sm" })}>
              {t("continuePayment")}
            </Link>
          </Notice>
        );
      }
      return (
        <Notice icon={<CalendarXIcon />} title={t("unpaidTitle")}>
          <p>{t("unpaid")}</p>
        </Notice>
      );
    case "PENDING_HOST_APPROVAL":
      return (
        <Notice icon={<HourglassIcon />} title={t("pendingTitle")}>
          <p>
            {t("pending", {
              name: host,
              deadline: trip.expiresAt ? when(trip.expiresAt) : "—",
              held: amount(trip.money.held),
            })}
          </p>
        </Notice>
      );
    case "CONFIRMED":
      return (
        <Notice icon={<CalendarCheckIcon />} title={t("confirmedTitle")}>
          <p>{t("confirmed")}</p>
        </Notice>
      );
    case "COMPLETED":
      return (
        <Notice icon={<CalendarCheckIcon />} title={t("completedTitle")}>
          <p>{t("completed", { name: host })}</p>
        </Notice>
      );
    case "DECLINED":
      return (
        <Notice icon={<CalendarXIcon />} title={t("declinedTitle")}>
          {trip.cancellationReason && <p>{t("reason", { reason: trip.cancellationReason })}</p>}
          <p>{t("released")}</p>
          <Link href="/search" className={buttonVariants({ size: "sm", variant: "outline" })}>
            {t("searchAgain")}
          </Link>
        </Notice>
      );
    case "EXPIRED":
      return trip.submittedAt ? (
        <Notice icon={<CalendarXIcon />} title={t("requestExpiredTitle")}>
          <p>{t("requestExpired", { name: host })}</p>
        </Notice>
      ) : (
        <Notice icon={<CalendarXIcon />} title={t("unpaidTitle")}>
          <p>{t("unpaid")}</p>
        </Notice>
      );
    case "CANCELLED_BY_GUEST":
      return trip.confirmedAt ? (
        <Notice icon={<CalendarXIcon />} title={t("cancelledByGuestTitle")}>
          <p>
            {trip.price.refundAmount > 0
              ? t("cancelledByGuest", { refund: amount(trip.price.refundAmount) })
              : t("cancelledNoRefund")}
          </p>
        </Notice>
      ) : (
        <Notice icon={<CalendarXIcon />} title={t("withdrawnTitle")}>
          <p>{t("released")}</p>
        </Notice>
      );
    case "CANCELLED_BY_HOST":
      return (
        <Notice icon={<CircleAlertIcon />} title={t("cancelledByHostTitle")} destructive>
          {trip.cancellationReason && <p>{t("reason", { reason: trip.cancellationReason })}</p>}
          <p>{t("cancelledByHost", { refund: amount(trip.price.refundAmount) })}</p>
          <Link href="/search" className={buttonVariants({ size: "sm", variant: "outline" })}>
            {t("searchAgain")}
          </Link>
        </Notice>
      );
  }
}

function Notice({
  icon,
  title,
  destructive = false,
  children,
}: {
  icon: ReactNode;
  title: string;
  destructive?: boolean;
  children: ReactNode;
}) {
  return (
    <Alert variant={destructive ? "destructive" : "default"} role="status">
      {icon}
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="flex flex-col items-start gap-2">{children}</AlertDescription>
    </Alert>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-sm font-medium">{label}</dt>
      <dd className="text-sm text-muted-foreground">{children}</dd>
    </div>
  );
}

function TripSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-hidden="true">
      <Skeleton className="h-9 w-2/3" />
      <Skeleton className="h-16 w-full" />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-16">
        <div className="flex flex-col gap-4">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-80 w-full" />
        </div>
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    </div>
  );
}
