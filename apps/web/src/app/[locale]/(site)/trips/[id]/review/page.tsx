import type { TripDetail } from "@beeana/shared";
import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import { notFound, unstable_rethrow } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ReviewForm } from "@/components/reviews/review-form";
import { Skeleton } from "@/components/ui/skeleton";
import { Link, redirect } from "@/i18n/navigation";
import { ApiError } from "@/lib/api/client";
import { serverApiFetch } from "@/lib/api/server";
import { requireUser } from "@/lib/auth/session";
import { formatStayRange } from "@/lib/format/stay-range";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("tripReview"), robots: { index: false } };
}

type TripReviewPageProps = PageProps<"/[locale]/trips/[id]/review">;

/** Khách viết hoặc sửa đánh giá chuyến đi; không còn viết được thì về trang chuyến đi */
export default function TripReviewPage({ params }: TripReviewPageProps) {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6 sm:py-10">
      <Suspense fallback={<ReviewFormSkeleton />}>
        <TripReview params={params} />
      </Suspense>
    </div>
  );
}

async function TripReview({ params }: Pick<TripReviewPageProps, "params">) {
  const { id } = await params;
  await requireUser(`/trips/${id}/review`);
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
  const { review } = trip;
  if (review.status !== "OPEN" && !review.editable) {
    redirect({ href: `/trips/${id}`, locale: await getLocale() });
  }

  const [t, format] = await Promise.all([getTranslations("Reviews.form"), getFormatter()]);
  return (
    <article className="flex flex-col gap-8">
      <Link
        href={`/trips/${trip.id}`}
        className="flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" aria-hidden="true" />
        {t("backToTrip")}
      </Link>
      <header className="-mt-2 flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
          {t("guestTitle", { title: trip.listing.title })}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("guestStay", {
            dates: formatStayRange(format, trip.checkIn, trip.checkOut),
            name: trip.host.firstName,
          })}
        </p>
      </header>
      <ReviewForm
        audience="guest"
        bookingId={trip.id}
        counterpartName={trip.host.firstName}
        initial={review.mine}
        deadline={
          review.deadline
            ? format.dateTime(new Date(review.deadline), { dateStyle: "medium", timeStyle: "short" })
            : ""
        }
        returnHref={`/trips/${trip.id}`}
      />
    </article>
  );
}

function ReviewFormSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-hidden="true">
      <Skeleton className="h-9 w-3/4" />
      <Skeleton className="h-12 w-60" />
      <div className="grid gap-6 sm:grid-cols-2">
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
      </div>
      <Skeleton className="h-40 w-full" />
    </div>
  );
}
