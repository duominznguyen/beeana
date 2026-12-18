"use client";

import type { AmenityGroupDto, ListingDetail, ListingStep } from "@beeana/shared";
import { CircleAlertIcon, IdCardIcon, MailWarningIcon } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { apiFetch } from "@/lib/api/client";
import { localized } from "@/lib/listings/localized";
import { cn } from "@/lib/utils";
import { StepForm, stepHref } from "./step-form";

interface ReviewStepProps {
  listing: ListingDetail;
  groups: AmenityGroupDto[];
  emailVerified: boolean;
  identityVerified: boolean;
}

/** Xem lại toàn bộ thông tin rồi gửi duyệt. Listing đã duyệt thì chỉ xem lại (mọi thay đổi đã được lưu). */
export function ReviewStep({ listing, groups, emailVerified, identityVerified }: ReviewStepProps) {
  const t = useTranslations("Wizard.review");
  const tl = useTranslations("Listing");
  const format = useFormatter();
  const locale = useLocale();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const canSubmit = listing.status === "DRAFT" || listing.status === "REJECTED";
  const amenityNames = groups
    .flatMap((group) => group.amenities)
    .filter((amenity) => listing.amenityIds.includes(amenity.id))
    .map((amenity) => localized(amenity.name, locale));
  const money = (value: number) => format.number(value, { style: "currency", currency: listing.currency });

  async function submit(): Promise<boolean> {
    if (!canSubmit) {
      return true;
    }
    setPending(true);
    setError(null);
    try {
      await apiFetch(`/host/listings/${listing.id}/submit`, { method: "POST" });
      return true;
    } catch (caught) {
      setError(caught);
      return false;
    } finally {
      setPending(false);
    }
  }

  return (
    <StepForm
      listing={listing}
      step="review"
      title={t("title")}
      description={canSubmit ? t("description") : t("descriptionEdit")}
      onSave={submit}
      pending={pending}
      error={error}
      nextLabel={canSubmit ? t("submit") : t("done")}
    >
      {listing.status === "REJECTED" && listing.moderationReason && (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>{t("rejected")}</AlertTitle>
          <AlertDescription>{listing.moderationReason}</AlertDescription>
        </Alert>
      )}
      {canSubmit && listing.missingSteps.length > 0 && (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>{t("missing")}</AlertTitle>
          <AlertDescription>
            <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
              {listing.missingSteps.map((step) => (
                <li key={step}>
                  <Link href={stepHref(listing.id, step)} className="underline underline-offset-4">
                    {t(`steps.${step}`)}
                  </Link>
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}
      {canSubmit && !emailVerified && (
        <Alert>
          <MailWarningIcon />
          <AlertTitle>{t("emailTitle")}</AlertTitle>
          <AlertDescription>
            {t("email")}{" "}
            <Link href="/account" className="underline underline-offset-4">
              {t("toAccount")}
            </Link>
          </AlertDescription>
        </Alert>
      )}
      {!identityVerified && (
        <Alert>
          <IdCardIcon />
          <AlertTitle>{t("identityTitle")}</AlertTitle>
          <AlertDescription>
            {t("identity")}{" "}
            <Link href="/account/identity-verification" className="underline underline-offset-4">
              {t("verifyNow")}
            </Link>
          </AlertDescription>
        </Alert>
      )}

      {listing.photos.length > 0 && (
        <div className="grid grid-cols-4 gap-2 overflow-hidden rounded-xl">
          {listing.photos.slice(0, 5).map((photo, index) => (
            // eslint-disable-next-line @next/next/no-img-element -- ảnh từ kho file
            <img
              key={photo.id}
              src={photo.url}
              alt=""
              className={cn("aspect-square size-full object-cover", index === 0 && "col-span-2 row-span-2")}
            />
          ))}
        </div>
      )}

      <dl className="flex flex-col divide-y rounded-xl border">
        <Row step="type" listing={listing} label={t("steps.type")}>
          {listing.propertyType && tl(`propertyType.${listing.propertyType}`)}
          {listing.roomType && ` · ${tl(`roomType.${listing.roomType}`)}`}
        </Row>
        <Row step="location" listing={listing} label={t("steps.location")}>
          {listing.location?.formattedAddress}
        </Row>
        <Row step="capacity" listing={listing} label={t("steps.capacity")}>
          {t("capacity", {
            guests: listing.maxGuests,
            bedrooms: listing.bedrooms,
            beds: listing.beds,
            bathrooms: listing.bathrooms,
          })}
        </Row>
        <Row step="amenities" listing={listing} label={t("steps.amenities")}>
          {amenityNames.length > 0 ? amenityNames.join(", ") : t("none")}
        </Row>
        <Row step="photos" listing={listing} label={t("steps.photos")}>
          {t("photos", { count: listing.photos.length })}
        </Row>
        <Row step="description" listing={listing} label={t("steps.description")}>
          {listing.title && <span className="font-medium">{listing.title}</span>}
          {listing.description && (
            <span className="line-clamp-3 whitespace-pre-line text-muted-foreground">{listing.description}</span>
          )}
        </Row>
        <Row step="pricing" listing={listing} label={t("steps.pricing")}>
          {listing.basePrice !== null && t("price", { price: money(listing.basePrice) })}
          {listing.weeklyDiscountPercent !== null && (
            <span>{t("weekly", { percent: listing.weeklyDiscountPercent })}</span>
          )}
          {listing.monthlyDiscountPercent !== null && (
            <span>{t("monthly", { percent: listing.monthlyDiscountPercent })}</span>
          )}
          {listing.newListingPromoEnabled && <span>{t("promo")}</span>}
        </Row>
        <Row step="booking" listing={listing} label={t("steps.booking")}>
          {listing.instantBook ? t("instant") : t("request")}
          <span>{t("nights", { min: listing.minNights, max: listing.maxNights })}</span>
        </Row>
        <Row step="rules" listing={listing} label={t("steps.rules")}>
          {tl(`cancellation.${listing.cancellationPolicy}`)}
          {listing.checkInStartTime && listing.checkOutTime && (
            <span>
              {t("times", {
                checkIn: listing.checkInEndTime
                  ? `${listing.checkInStartTime}–${listing.checkInEndTime}`
                  : t("from", { time: listing.checkInStartTime }),
                checkOut: listing.checkOutTime,
              })}
            </span>
          )}
        </Row>
      </dl>
    </StepForm>
  );
}

function Row({
  step,
  listing,
  label,
  children,
}: {
  step: ListingStep;
  listing: ListingDetail;
  label: string;
  children: ReactNode;
}) {
  const t = useTranslations("Wizard.review");
  const missing = listing.missingSteps.includes(step);
  return (
    <div className="flex items-start justify-between gap-4 p-4">
      <div className="flex min-w-0 flex-col gap-1">
        <dt className={cn("text-sm text-muted-foreground", missing && "text-destructive")}>
          {label}
          {missing && ` · ${t("incomplete")}`}
        </dt>
        <dd className="flex flex-col gap-0.5">{children}</dd>
      </div>
      <Link href={stepHref(listing.id, step)} className={buttonVariants({ variant: "link", className: "px-0" })}>
        {t("edit")}
      </Link>
    </div>
  );
}
