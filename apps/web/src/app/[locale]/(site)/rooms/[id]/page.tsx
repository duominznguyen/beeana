import type { PublicListingDetail } from "@beeana/shared";
import {
  AwardIcon,
  BadgeCheckIcon,
  CalendarXIcon,
  CigaretteOffIcon,
  ClockIcon,
  MapPinIcon,
  PartyPopperIcon,
  PawPrintIcon,
  StarIcon,
  ZapIcon,
} from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { cache, Suspense, type ReactNode } from "react";
import { AmenityList } from "@/components/listing/amenity-list";
import { BookingPanel } from "@/components/listing/booking-panel";
import { CancellationRuleText } from "@/components/listing/cancellation-rule-text";
import { ContactHost } from "@/components/listing/contact-host";
import { HostResponse } from "@/components/listing/host-response";
import { LocationSection } from "@/components/listing/location-section";
import { PhotoGallery } from "@/components/listing/photo-gallery";
import { ReportLink } from "@/components/reports/report-link";
import { ListingReviewsSection } from "@/components/reviews/listing-reviews";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { UserAvatar } from "@/components/user-avatar";
import { HeartButton } from "@/components/wishlists/heart-button";
import { Link } from "@/i18n/navigation";
import { ApiError } from "@/lib/api/client";
import { publicApiFetch } from "@/lib/api/server";
import { openGraphBase } from "@/lib/site";

/**
 * Chi tiết công khai của một chỗ ở, không phụ thuộc người xem (không gửi cookie).
 * id sai định dạng (400), không có hoặc không còn hiển thị (404) đều là trang 404.
 */
const getListing = cache(async (id: string) => {
  try {
    return await publicApiFetch<PublicListingDetail>(`/listings/${encodeURIComponent(id)}`);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 400 || error.status === 404)) {
      notFound();
    }
    throw error;
  }
});

export async function generateMetadata({ params }: PageProps<"/[locale]/rooms/[id]">): Promise<Metadata> {
  const { id, locale } = await params;
  const listing = await getListing(id);
  const description = listing.description.replace(/\s+/g, " ").slice(0, 160);
  const cover = listing.photos[0]?.url;
  const url = `/${locale}/rooms/${listing.id}`;
  return {
    title: listing.title,
    description,
    alternates: { canonical: url },
    openGraph: {
      ...openGraphBase(locale),
      title: listing.title,
      description,
      url,
      images: cover ? [{ url: cover, alt: listing.title }] : undefined,
    },
  };
}

export default function RoomPage({ params }: PageProps<"/[locale]/rooms/[id]">) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-6 pb-24 sm:px-6 sm:pt-8 lg:pb-12">
      <Suspense fallback={<RoomSkeleton />}>
        <Room params={params} />
      </Suspense>
    </div>
  );
}

async function Room({ params }: Pick<PageProps<"/[locale]/rooms/[id]">, "params">) {
  const { id } = await params;
  const [listing, t, tListing, format] = await Promise.all([
    getListing(id),
    getTranslations("ListingPage"),
    getTranslations("Listing"),
    getFormatter(),
  ]);
  const place = [listing.ward, listing.district, listing.province].filter(Boolean).join(", ");
  // Phòng không có tên: "Phòng ngủ 1", "Phòng ngủ 2"..., đánh số riêng theo từng loại; loại chỉ có một thì không đánh số
  const roomNames = listing.rooms.map((room, index) => {
    if (room.name) {
      return room.name;
    }
    const sameType = listing.rooms.filter((other) => other.type === room.type);
    const type = tListing(`spaceType.${room.type}`);
    if (sameType.length === 1) {
      return type;
    }
    return t("roomName", { type, index: listing.rooms.slice(0, index + 1).filter((other) => other.type === room.type).length });
  });
  const rated = listing.ratingAvg !== null && listing.reviewCount > 0;

  return (
    <article className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <div className="flex items-start justify-between gap-4">
          <h1 className="text-2xl font-semibold text-balance sm:text-3xl">{listing.title}</h1>
          <HeartButton listingId={listing.id} listingTitle={listing.title} variant="inline" />
        </div>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span className="flex items-center gap-1 font-medium">
            <StarIcon className="size-4 fill-current" aria-hidden="true" />
            {rated
              ? t("rating", { rating: format.number(listing.ratingAvg!, { maximumFractionDigits: 2 }), count: listing.reviewCount })
              : t("new")}
          </span>
          <span aria-hidden="true">·</span>
          <span className="flex items-center gap-1 text-muted-foreground">
            <MapPinIcon className="size-4" aria-hidden="true" />
            {place}
          </span>
        </p>
      </header>

      <PhotoGallery photos={listing.photos} title={listing.title} />

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-16">
        <div className="flex flex-col gap-8">
          <section className="flex flex-col gap-1">
            <h2 className="text-xl font-semibold">
              {t("overview", {
                type: tListing(`roomType.${listing.roomType}`),
                propertyType: tListing(`propertyType.${listing.propertyType}`),
              })}
            </h2>
            <p className="text-muted-foreground">
              {t("capacity", {
                guests: listing.maxGuests,
                bedrooms: listing.bedrooms,
                beds: listing.beds,
                bathrooms: listing.bathrooms,
              })}
            </p>
          </section>

          <Separator />
          <div className="flex flex-col gap-4">
            <Link
              href={`/users/${listing.host.id}`}
              className="flex items-center gap-4 rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <UserAvatar user={listing.host} className="size-12 text-lg" />
              <span className="flex flex-col gap-1">
                <span className="font-semibold">{t("hostedBy", { name: listing.host.firstName })}</span>
                <span className="flex flex-wrap gap-2">
                  {listing.host.isSuperhost && (
                    <Badge>
                      <AwardIcon data-icon="inline-start" />
                      {t("superhost")}
                    </Badge>
                  )}
                  {listing.host.identityVerified && (
                    <Badge variant="secondary">
                      <BadgeCheckIcon data-icon="inline-start" />
                      {t("identityVerified")}
                    </Badge>
                  )}
                  <span className="text-sm text-muted-foreground">
                    {t("hostSince", {
                      date: format.dateTime(new Date(listing.host.joinedAt), { month: "long", year: "numeric" }),
                    })}
                  </span>
                </span>
              </span>
            </Link>
            <HostResponse stats={listing.host} />
            {/* Phụ thuộc người xem (đã đăng nhập, là chủ nhà, đã có hội thoại) nên tải riêng */}
            <Suspense fallback={null}>
              <ContactHost listingId={listing.id} hostId={listing.host.id} hostName={listing.host.firstName} />
            </Suspense>
          </div>

          <Separator />
          <ul className="flex flex-col gap-5">
            {listing.instantBook && (
              <Highlight icon={<ZapIcon />} title={t("instantBook")} hint={t("instantBookHint")} />
            )}
            <Highlight
              icon={<CalendarXIcon />}
              title={t("cancellationShort", { policy: tListing(`cancellation.${listing.cancellationPolicy}`) })}
              hint={<CancellationRuleText rule={listing.cancellationRule} />}
            />
          </ul>

          <Separator />
          <Section title={t("about")}>
            <p className="whitespace-pre-line text-pretty">{listing.description}</p>
          </Section>

          {listing.rooms.length > 0 && (
            <>
              <Separator />
              <Section title={t("sleeping")}>
                <ul className="grid gap-4 sm:grid-cols-2">
                  {listing.rooms.map((room, index) => (
                    <li key={index} className="flex flex-col gap-1 rounded-xl border p-4">
                      <span className="font-medium">
                        {roomNames[index]}
                      </span>
                      <span className="text-sm text-muted-foreground">
                        {room.beds
                          .map((bed) => t("bed", { type: tListing(`bedType.${bed.type}`), count: bed.quantity }))
                          .join(", ") || t("noBeds")}
                      </span>
                    </li>
                  ))}
                </ul>
              </Section>
            </>
          )}

          <Separator />
          <Section title={t("amenitiesTitle")}>
            <AmenityList groups={listing.amenities} />
          </Section>

          <Separator />
          <Section title={t("location")}>
            <p className="text-muted-foreground">{place}</p>
            <LocationSection position={listing.position} />
            <p className="text-sm text-muted-foreground">{t("locationHint")}</p>
          </Section>

          <Separator />
          <Section title={t("rules")}>
            <ul className="grid gap-4 sm:grid-cols-2">
              <Rule icon={<ClockIcon />}>
                {listing.checkInStartTime
                  ? listing.checkInEndTime
                    ? t("checkInWindow", { start: listing.checkInStartTime, end: listing.checkInEndTime })
                    : t("checkInFrom", { start: listing.checkInStartTime })
                  : t("checkInFlexible")}
              </Rule>
              {listing.checkOutTime && <Rule icon={<ClockIcon />}>{t("checkOut", { time: listing.checkOutTime })}</Rule>}
              <Rule icon={<PawPrintIcon />}>{listing.petsAllowed ? t("petsAllowed") : t("petsNotAllowed")}</Rule>
              <Rule icon={<CigaretteOffIcon />}>
                {listing.smokingAllowed ? t("smokingAllowed") : t("smokingNotAllowed")}
              </Rule>
              <Rule icon={<PartyPopperIcon />}>
                {listing.eventsAllowed ? t("eventsAllowed") : t("eventsNotAllowed")}
              </Rule>
            </ul>
            {listing.additionalRules && (
              <div className="flex flex-col gap-1">
                <h3 className="font-medium">{t("additionalRules")}</h3>
                <p className="whitespace-pre-line text-muted-foreground">{listing.additionalRules}</p>
              </div>
            )}
          </Section>

          <Separator />
          <Section title={t("cancellationTitle")}>
            <p>
              <span className="font-medium">{tListing(`cancellation.${listing.cancellationPolicy}`)}. </span>
              <CancellationRuleText rule={listing.cancellationRule} />
            </p>
          </Section>

          <Separator />
          <Section title={t("reviewsTitle")}>
            <Suspense fallback={<Skeleton className="h-48 w-full" />}>
              <ListingReviewsSection listingId={listing.id} hostName={listing.host.firstName} />
            </Suspense>
          </Section>
        </div>

        {/* Màn hình hẹp: khung đặt phòng nằm cuối trang, thanh dưới cùng dẫn tới đó */}
        <aside id="booking" className="scroll-mt-20">
          <div className="flex flex-col items-center gap-4 lg:sticky lg:top-24">
            <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
              <BookingPanel listing={listing} />
            </Suspense>
            <Suspense fallback={null}>
              <ReportLink
                targetType="LISTING"
                targetId={listing.id}
                ownerId={listing.host.id}
                label={t("reportListing")}
                returnTo={`/rooms/${listing.id}`}
              />
            </Suspense>
          </div>
        </aside>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-4 border-t bg-background px-4 py-3 lg:hidden">
        <p className="text-sm">
          {t.rich("perNight", {
            price: format.number(listing.basePrice, { style: "currency", currency: listing.currency }),
            strong: (chunks) => <strong className="text-base font-semibold">{chunks}</strong>,
          })}
        </p>
        <a href="#booking" className={buttonVariants({ size: "lg", className: "px-5" })}>
          {t("checkAvailability")}
        </a>
      </div>
    </article>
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

function Highlight({ icon, title, hint }: { icon: ReactNode; title: string; hint: ReactNode }) {
  return (
    <li className="flex gap-4">
      <span className="mt-0.5 shrink-0 [&_svg]:size-6" aria-hidden="true">
        {icon}
      </span>
      <span className="flex flex-col gap-0.5">
        <span className="font-medium">{title}</span>
        <span className="text-sm text-muted-foreground">{hint}</span>
      </span>
    </li>
  );
}

function Rule({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-center gap-3">
      <span className="shrink-0 [&_svg]:size-5" aria-hidden="true">
        {icon}
      </span>
      {children}
    </li>
  );
}

function RoomSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <Skeleton className="h-8 w-2/3" />
      <Skeleton className="aspect-[4/3] rounded-2xl sm:aspect-[2/1]" />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-16">
        <div className="flex flex-col gap-3">
          <Skeleton className="h-6 w-1/2" />
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-24 w-full" />
        </div>
        <Skeleton className="hidden h-96 rounded-2xl lg:block" />
      </div>
    </div>
  );
}
