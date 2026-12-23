import { ErrorCode, bookingPreviewQuerySchema, type BookingPreview, type ResumeStay } from "@beeana/shared";
import { CalendarXIcon, ChevronLeftIcon, ImageIcon, InfoIcon, StarIcon } from "lucide-react";
import type { Metadata } from "next";
import { notFound, unstable_rethrow } from "next/navigation";
import { getFormatter, getMessages, getTranslations } from "next-intl/server";
import { Suspense, type ReactNode } from "react";
import { CheckoutForm } from "@/components/booking/checkout-form";
import { PriceBreakdown } from "@/components/booking/price-breakdown";
import { RefundSchedule } from "@/components/booking/refund-schedule";
import { CancellationRuleText } from "@/components/listing/cancellation-rule-text";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { ApiError } from "@/lib/api/client";
import { errorMessageKey } from "@/lib/api/error-message";
import { serverApiFetch } from "@/lib/api/server";
import { requireUser } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("checkout"), robots: { index: false } };
}

type CheckoutPageProps = PageProps<"/[locale]/book/[listingId]">;

/** Trang đặt phòng (G4): xem lại chuyến đi, giá, chính sách hủy, rồi giữ lịch và sang cổng thanh toán */
export default function CheckoutPage({ params, searchParams }: CheckoutPageProps) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <Suspense fallback={<CheckoutSkeleton />}>
        <Checkout params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Trang chi tiết chỗ ở, giữ ngày và số khách đã chọn để khách sửa lại */
function roomPath(listingId: string, query: Record<string, string>) {
  const search = new URLSearchParams(query).toString();
  return `/rooms/${listingId}${search ? `?${search}` : ""}`;
}

async function Checkout({ params, searchParams }: CheckoutPageProps) {
  const [{ listingId }, rawQuery] = await Promise.all([params, searchParams]);
  const query = Object.fromEntries(
    (["checkIn", "checkOut", "guests"] as const).flatMap((key) => {
      const value = first(rawQuery[key]);
      return value === undefined ? [] : [[key, value]];
    }),
  ) as Record<string, string>;
  const search = new URLSearchParams(query).toString();
  await requireUser(`/book/${listingId}${search ? `?${search}` : ""}`);

  const parsed = bookingPreviewQuerySchema.safeParse({ listingId, ...query });
  if (!parsed.success) {
    if (parsed.error.issues.some((issue) => issue.path[0] === "listingId")) {
      notFound();
    }
    return <CheckoutProblem listingHref={roomPath(listingId, {})} />;
  }

  let preview: BookingPreview;
  try {
    preview = await serverApiFetch<BookingPreview>(
      `/bookings/preview?${new URLSearchParams({ listingId, ...query })}`,
    );
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof ApiError) {
      if (error.status === 404) {
        notFound();
      }
      if (error.status === 400 || error.status === 403 || error.status === 409) {
        return <CheckoutProblem error={error} listingHref={roomPath(listingId, query)} />;
      }
    }
    throw error;
  }

  const [t, tListing, tPage, format] = await Promise.all([
    getTranslations("Checkout"),
    getTranslations("Listing"),
    getTranslations("ListingPage"),
    getFormatter(),
  ]);
  const { listing, quote } = preview;
  const stay: ResumeStay = {
    listingId,
    checkIn: quote.checkIn,
    checkOut: quote.checkOut,
    guests: preview.guests,
  };
  const editHref = roomPath(listingId, {
    checkIn: stay.checkIn,
    checkOut: stay.checkOut,
    guests: String(stay.guests),
  });
  const instant = (iso: string) =>
    format.dateTime(new Date(iso), {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  const rated = listing.ratingAvg !== null && listing.reviewCount > 0;
  const place = [listing.ward, listing.province].filter(Boolean).join(", ");

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-center gap-2">
        <Link
          href={editHref}
          aria-label={t("back")}
          className={buttonVariants({ variant: "ghost", size: "icon-lg", className: "-ml-2 rounded-full" })}
        >
          <ChevronLeftIcon />
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {preview.mode === "INSTANT" ? t("titleInstant") : t("titleRequest")}
        </h1>
      </div>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-16">
        <div className="order-2 flex flex-col gap-8 lg:order-1">
          {preview.mode === "REQUEST" && (
            <Alert>
              <InfoIcon />
              <AlertTitle>{t("requestTitle")}</AlertTitle>
              <AlertDescription>
                {preview.instantBookNeedsTrackRecord && <p>{t("trackRecord")}</p>}
                <p>{t("requestDescription", { hours: preview.requestResponseHours })}</p>
              </AlertDescription>
            </Alert>
          )}

          <Section
            title={t("tripTitle")}
            aside={
              <Link href={`${editHref}#booking`} className="text-sm font-medium underline underline-offset-4">
                {t("edit")}
              </Link>
            }
          >
            <dl className="grid gap-4 sm:grid-cols-3">
              <Detail label={t("checkIn")}>{instant(preview.checkInAt)}</Detail>
              <Detail label={t("checkOut")}>{instant(preview.checkOutAt)}</Detail>
              <Detail label={t("guests")}>{t("guestCount", { count: preview.guests })}</Detail>
            </dl>
          </Section>

          <Separator />
          <Section title={t("cancellationTitle")}>
            <p className="text-sm">
              <span className="font-medium">{tListing(`cancellation.${listing.cancellationPolicy}`)}. </span>
              <span className="text-muted-foreground">
                <CancellationRuleText rule={listing.cancellationRule} />
              </span>
            </p>
            {preview.refundSchedule.length > 0 ? (
              <RefundSchedule schedule={preview.refundSchedule} currency={quote.currency} />
            ) : (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <CalendarXIcon className="size-4" aria-hidden="true" />
                {t("noCancellation")}
              </p>
            )}
          </Section>

          <Separator />
          <Section title={t("rulesTitle")}>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
              <li>{listing.petsAllowed ? tPage("petsAllowed") : tPage("petsNotAllowed")}</li>
              <li>{listing.smokingAllowed ? tPage("smokingAllowed") : tPage("smokingNotAllowed")}</li>
              <li>{listing.eventsAllowed ? tPage("eventsAllowed") : tPage("eventsNotAllowed")}</li>
            </ul>
            {listing.additionalRules && (
              <p className="whitespace-pre-line text-sm text-muted-foreground">{listing.additionalRules}</p>
            )}
            <p className="text-sm text-muted-foreground">{t("rulesAgreement")}</p>
          </Section>

          <Separator />
          <CheckoutForm preview={preview} stay={stay} />
        </div>

        <aside className="order-1 lg:order-2">
          <div className="flex flex-col gap-5 rounded-2xl border p-6 lg:sticky lg:top-24">
            <div className="flex gap-4">
              <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted text-muted-foreground">
                {listing.coverPhotoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- ảnh từ kho file
                  <img src={listing.coverPhotoUrl} alt="" className="size-full object-cover" />
                ) : (
                  <ImageIcon className="size-8" aria-hidden="true" />
                )}
              </div>
              <div className="flex min-w-0 flex-col gap-1">
                <p className="line-clamp-2 font-medium">{listing.title}</p>
                <p className="text-sm text-muted-foreground">
                  {tListing(`roomType.${listing.roomType}`)} · {place}
                </p>
                <p className="mt-auto flex items-center gap-1 text-sm">
                  <StarIcon className="size-3.5 fill-current" aria-hidden="true" />
                  {rated
                    ? tPage("rating", {
                        rating: format.number(listing.ratingAvg!, { maximumFractionDigits: 2 }),
                        count: listing.reviewCount,
                      })
                    : tPage("new")}
                </p>
              </div>
            </div>
            <Separator />
            <h2 className="text-lg font-semibold">{t("priceTitle")}</h2>
            <PriceBreakdown
              currency={quote.currency}
              nightlyRates={quote.nightlyRates}
              discount={quote.discount}
              total={quote.total}
            />
            <p className="text-xs text-muted-foreground">{t("noFees")}</p>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-xl font-semibold">{title}</h2>
        {aside}
      </div>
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

/** Không đặt được với lựa chọn này: thiếu hoặc sai ngày, hết chỗ, chỗ ở của chính mình... */
async function CheckoutProblem({ error, listingHref }: { error?: ApiError; listingHref: string }) {
  const [t, tErrors, messages] = await Promise.all([
    getTranslations("Checkout"),
    getTranslations("Errors"),
    getMessages(),
  ]);
  const unavailable = error?.code === ErrorCode.LISTING_DATES_UNAVAILABLE;
  const description = error ? tErrors(errorMessageKey(error, messages.Errors)) : t("problemMissingDates");

  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-4 rounded-2xl border px-6 py-12 text-center">
      <CalendarXIcon className="size-12 text-muted-foreground" aria-hidden="true" />
      <h1 className="text-xl font-semibold">{unavailable ? t("problemUnavailable") : t("problemTitle")}</h1>
      <p className="text-muted-foreground">{description}</p>
      <Link href={listingHref} className={buttonVariants({ variant: "outline" })}>
        {t("problemAction")}
      </Link>
    </div>
  );
}

function CheckoutSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-hidden="true">
      <Skeleton className="h-9 w-72" />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-16">
        <div className="flex flex-col gap-4">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    </div>
  );
}
