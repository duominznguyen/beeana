import type { AdminListingDetail } from "@beeana/shared";
import { ArrowLeftIcon, ExternalLinkIcon } from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { Suspense, type ReactNode } from "react";
import { AuditHistory } from "@/components/admin/audit-history";
import { ConfirmActionDialog, ReasonActionDialog } from "@/components/admin/moderation-dialogs";
import { ListingStatusBadge } from "@/components/host/listing-status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { UserAvatar } from "@/components/user-avatar";
import { Link } from "@/i18n/navigation";
import { localized } from "@/lib/listings/localized";
import { fetchOrNotFound, getAmenityGroups } from "@/lib/listings/server";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("adminListings") };
}

type Params = PageProps<"/[locale]/admin/listings/[id]">["params"];

export default async function AdminListingPage({ params }: { params: Params }) {
  const t = await getTranslations("Admin.listing");

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/admin/listings"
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
        <ListingReview params={params} />
      </Suspense>
    </div>
  );
}

async function ListingReview({ params }: { params: Params }) {
  const { id } = await params;
  const [listing, groups, t, format, locale] = await Promise.all([
    fetchOrNotFound<AdminListingDetail>(`/admin/listings/${encodeURIComponent(id)}`),
    getAmenityGroups(),
    getTranslations(),
    getFormatter(),
    getLocale(),
  ]);
  const hostName = t("Common.fullName", { firstName: listing.host.firstName, lastName: listing.host.lastName });
  const title = listing.title ?? t("HostListings.untitled");
  const money = (value: number) => format.number(value, { style: "currency", currency: listing.currency });
  const amenities = groups
    .flatMap((group) => group.amenities)
    .filter((amenity) => listing.amenityIds.includes(amenity.id))
    .map((amenity) => localized(amenity.name, locale));
  const base = `/admin/listings/${listing.id}`;
  const location = listing.location;

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold">{title}</h1>
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <ListingStatusBadge status={listing.status} />
            {listing.submittedAt && (
              <span>
                {t("Admin.listing.submittedAt", {
                  date: format.dateTime(new Date(listing.submittedAt), { dateStyle: "medium", timeStyle: "short" }),
                })}
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {listing.status === "PENDING_REVIEW" && (
            <>
              <ConfirmActionDialog
                endpoint={`${base}/approve`}
                text={{
                  trigger: t("Admin.listing.approve"),
                  title: t("Admin.listing.approveTitle", { title }),
                  description: listing.host.identityVerified
                    ? t("Admin.listing.approvePublish")
                    : t("Admin.listing.approveWait"),
                  confirm: t("Admin.listing.approveConfirm"),
                }}
              />
              <ReasonActionDialog
                endpoint={`${base}/reject`}
                text={{
                  trigger: t("Admin.listing.reject"),
                  title: t("Admin.listing.rejectTitle", { title }),
                  description: t("Admin.listing.rejectDescription"),
                  confirm: t("Admin.listing.rejectConfirm"),
                }}
              />
            </>
          )}
          {(listing.status === "APPROVED" || listing.status === "PUBLISHED" || listing.status === "UNLISTED") && (
            <ReasonActionDialog
              endpoint={`${base}/suspend`}
              text={{
                trigger: t("Admin.listing.suspend"),
                title: t("Admin.listing.suspendTitle", { title }),
                description: t("Admin.listing.suspendDescription"),
                confirm: t("Admin.listing.suspendConfirm"),
              }}
            />
          )}
          {listing.status === "SUSPENDED" && (
            <ConfirmActionDialog
              endpoint={`${base}/restore`}
              variant="outline"
              text={{
                trigger: t("Admin.listing.restore"),
                title: t("Admin.listing.restoreTitle", { title }),
                description: t("Admin.listing.restoreDescription"),
                confirm: t("Admin.listing.restoreConfirm"),
              }}
            />
          )}
        </div>
      </div>

      {listing.moderationReason && (
        <p className="rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {t("Admin.audit.reason", { reason: listing.moderationReason })}
        </p>
      )}

      {listing.photos.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {listing.photos.map((photo, index) => (
            <a
              key={photo.id}
              href={photo.url}
              target="_blank"
              rel="noreferrer"
              className={cn("overflow-hidden rounded-lg", index === 0 && "col-span-2 row-span-2")}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- ảnh từ kho file */}
              <img src={photo.url} alt={t("Admin.listing.photo", { number: index + 1 })} className="aspect-4/3 size-full object-cover" />
            </a>
          ))}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>{t("Admin.listing.details")}</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
                <Info label={t("Wizard.review.steps.type")}>
                  {listing.propertyType && t(`Listing.propertyType.${listing.propertyType}`)}
                  {listing.roomType && ` · ${t(`Listing.roomType.${listing.roomType}`)}`}
                </Info>
                <Info label={t("Wizard.review.steps.capacity")}>
                  {t("Wizard.review.capacity", {
                    guests: listing.maxGuests,
                    bedrooms: listing.bedrooms,
                    beds: listing.beds,
                    bathrooms: listing.bathrooms,
                  })}
                </Info>
                <Info label={t("Wizard.review.steps.location")} wide>
                  {location ? (
                    <span className="flex flex-col">
                      {location.formattedAddress}
                      <a
                        href={`https://www.google.com/maps?q=${location.latitude},${location.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex w-fit items-center gap-1 text-sm font-normal text-primary hover:underline"
                      >
                        {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}
                        <ExternalLinkIcon className="size-3.5" aria-hidden="true" />
                      </a>
                    </span>
                  ) : (
                    "—"
                  )}
                </Info>
                <Info label={t("Admin.listing.rooms")} wide>
                  <ul className="flex flex-col gap-0.5 font-normal">
                    {listing.rooms.map((room, index) => (
                      <li key={index}>
                        <span className="font-medium">{room.name ?? t(`Listing.spaceType.${room.type}`)}</span>
                        {room.beds.length > 0 &&
                          `: ${room.beds.map((bed) => `${bed.quantity} × ${t(`Listing.bedType.${bed.type}`)}`).join(", ")}`}
                      </li>
                    ))}
                  </ul>
                </Info>
                <Info label={t("Wizard.review.steps.amenities")} wide>
                  <span className="font-normal">{amenities.length > 0 ? amenities.join(", ") : "—"}</span>
                </Info>
                <Info label={t("Admin.listing.description")} wide>
                  <span className="font-normal whitespace-pre-line">{listing.description ?? "—"}</span>
                </Info>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                <h2>{t("Admin.listing.pricingAndRules")}</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
                <Info label={t("Wizard.pricing.basePrice")}>
                  {listing.basePrice !== null ? money(listing.basePrice) : "—"}
                </Info>
                <Info label={t("Wizard.pricing.discounts")}>
                  {[
                    listing.weeklyDiscountPercent !== null &&
                      t("Wizard.review.weekly", { percent: listing.weeklyDiscountPercent }),
                    listing.monthlyDiscountPercent !== null &&
                      t("Wizard.review.monthly", { percent: listing.monthlyDiscountPercent }),
                    listing.newListingPromoEnabled && t("Wizard.review.promo"),
                  ]
                    .filter(Boolean)
                    .join(" · ") || "—"}
                </Info>
                <Info label={t("Wizard.review.steps.booking")}>
                  {listing.instantBook ? t("Wizard.review.instant") : t("Wizard.review.request")} ·{" "}
                  {t("Wizard.review.nights", { min: listing.minNights, max: listing.maxNights })}
                </Info>
                <Info label={t("Wizard.rules.cancellation")}>{t(`Listing.cancellation.${listing.cancellationPolicy}`)}</Info>
                <Info label={t("Wizard.rules.times")}>
                  {listing.checkInStartTime && listing.checkOutTime
                    ? t("Wizard.review.times", {
                        checkIn: listing.checkInEndTime
                          ? `${listing.checkInStartTime}–${listing.checkInEndTime}`
                          : t("Wizard.review.from", { time: listing.checkInStartTime }),
                        checkOut: listing.checkOutTime,
                      })
                    : "—"}
                </Info>
                <Info label={t("Wizard.rules.houseRules")}>
                  {(["petsAllowed", "smokingAllowed", "eventsAllowed"] as const)
                    .map((rule) => `${t(`Wizard.rules.${rule}`)}: ${listing[rule] ? t("Admin.user.yes") : t("Admin.user.no")}`)
                    .join(" · ")}
                </Info>
                <Info label={t("Wizard.rules.additional")} wide>
                  <span className="font-normal whitespace-pre-line">{listing.additionalRules ?? "—"}</span>
                </Info>
              </dl>
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>{t("Admin.listing.host")}</h2>
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <Link href={`/admin/users/${listing.host.id}`} className="flex items-center gap-3 hover:underline">
                <UserAvatar user={listing.host} />
                <span className="flex min-w-0 flex-col">
                  <span className="font-medium">{hostName}</span>
                  <span className="truncate text-sm text-muted-foreground">{listing.host.email}</span>
                </span>
              </Link>
              <p className="text-sm">
                {listing.host.identityVerified
                  ? t("Admin.listings.hostVerified")
                  : t("Admin.listings.hostUnverified")}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>{t("Admin.user.history")}</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <AuditHistory entries={listing.history} />
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

function Info({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}
