import { EDITABLE_LISTING_STATUSES, LISTING_STEPS, type ListingDetail, type ListingStep } from "@beeana/shared";
import { LockIcon } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AmenitiesStep } from "@/components/host/wizard/amenities-step";
import { BookingStep } from "@/components/host/wizard/booking-step";
import { CapacityStep } from "@/components/host/wizard/capacity-step";
import { DescriptionStep } from "@/components/host/wizard/description-step";
import { LocationStep } from "@/components/host/wizard/location-step";
import { PhotosStep } from "@/components/host/wizard/photos-step";
import { PricingStep } from "@/components/host/wizard/pricing-step";
import { ReviewStep } from "@/components/host/wizard/review-step";
import { RulesStep } from "@/components/host/wizard/rules-step";
import { TypeStep } from "@/components/host/wizard/type-step";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { requireUser } from "@/lib/auth/session";
import { getAmenityGroups, getHostListing, getHostOverview, getPublicSettings } from "@/lib/listings/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("listingEditor") };
}

type Params = PageProps<"/[locale]/host/listings/[id]/edit/[step]">["params"];

/** Wizard đăng chỗ ở (H1): mỗi bước một trang, lưu nháp khi chuyển bước */
export default function ListingEditorPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<WizardSkeleton />}>
      <WizardStep params={params} />
    </Suspense>
  );
}

function isListingStep(value: string): value is ListingStep {
  return (LISTING_STEPS as readonly string[]).includes(value);
}

async function WizardStep({ params }: { params: Params }) {
  const { id, step } = await params;
  if (!isListingStep(step)) {
    notFound();
  }
  await requireUser(`/host/listings/${id}/edit/${step}`);
  const listing = await getHostListing(id);
  if (!EDITABLE_LISTING_STATUSES.includes(listing.status)) {
    return <LockedListing listing={listing} />;
  }

  switch (step) {
    case "type":
      return <TypeStep listing={listing} />;
    case "location":
      return <LocationStep listing={listing} />;
    case "capacity":
      return <CapacityStep listing={listing} />;
    case "amenities":
      return <AmenitiesStep listing={listing} groups={await getAmenityGroups()} />;
    case "photos":
      return <PhotosStep listing={listing} />;
    case "description":
      return <DescriptionStep listing={listing} />;
    case "pricing":
      return <PricingStep listing={listing} settings={await getHostOverview()} />;
    case "booking":
      return (
        <BookingStep listing={listing} requestResponseHours={(await getPublicSettings()).requestResponseHours} />
      );
    case "rules":
      return <RulesStep listing={listing} policies={(await getPublicSettings()).cancellationPolicies} />;
    case "review": {
      const [groups, overview] = await Promise.all([getAmenityGroups(), getHostOverview()]);
      return (
        <ReviewStep
          listing={listing}
          groups={groups}
          emailVerified={overview.emailVerified}
          identityVerified={overview.identityVerified}
        />
      );
    }
  }
}

async function LockedListing({ listing }: { listing: ListingDetail }) {
  const t = await getTranslations("Wizard.locked");
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-4 px-4 py-20 text-center">
      <LockIcon className="size-10 text-muted-foreground" aria-hidden="true" />
      <h1 className="text-2xl font-semibold">{t(listing.status === "SUSPENDED" ? "suspendedTitle" : "pendingTitle")}</h1>
      <p className="text-muted-foreground">
        {listing.status === "SUSPENDED" ? t("suspended") : t("pending")}
      </p>
      {listing.status === "SUSPENDED" && listing.moderationReason && (
        <p className="rounded-lg bg-muted px-4 py-3 text-sm">{t("reason", { reason: listing.moderationReason })}</p>
      )}
      <Link href="/host/listings" className={buttonVariants({ variant: "outline" })}>
        {t("back")}
      </Link>
    </div>
  );
}

function WizardSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-10 sm:px-6" aria-hidden="true">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-9 w-80" />
      <Skeleton className="h-5 w-full" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-24 rounded-xl" />
        ))}
      </div>
    </div>
  );
}
