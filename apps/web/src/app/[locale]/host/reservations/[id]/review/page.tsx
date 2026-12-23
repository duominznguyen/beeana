import type { ReservationDetail } from "@beeana/shared";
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
  return { title: t("reservationReview"), robots: { index: false } };
}

type ReservationReviewPageProps = PageProps<"/[locale]/host/reservations/[id]/review">;

/** Host viết hoặc sửa đánh giá khách; không còn viết được thì về trang đặt phòng */
export default function ReservationReviewPage({ params }: ReservationReviewPageProps) {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6 sm:py-10">
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <ReservationReview params={params} />
      </Suspense>
    </div>
  );
}

async function ReservationReview({ params }: Pick<ReservationReviewPageProps, "params">) {
  const { id } = await params;
  await requireUser(`/host/reservations/${id}/review`);
  let reservation: ReservationDetail;
  try {
    reservation = await serverApiFetch<ReservationDetail>(`/host/reservations/${encodeURIComponent(id)}`);
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof ApiError && (error.status === 400 || error.status === 404)) {
      notFound();
    }
    throw error;
  }
  const { review, guest } = reservation;
  if (review.status !== "OPEN" && !review.editable) {
    redirect({ href: `/host/reservations/${id}`, locale: await getLocale() });
  }

  const [t, format] = await Promise.all([getTranslations("Reviews.form"), getFormatter()]);
  return (
    <article className="flex flex-col gap-8">
      <Link
        href={`/host/reservations/${reservation.id}`}
        className="flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" aria-hidden="true" />
        {t("backToReservation")}
      </Link>
      <header className="-mt-2 flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
          {t("hostTitle", { name: guest.firstName })}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("hostStay", {
            dates: formatStayRange(format, reservation.checkIn, reservation.checkOut),
            title: reservation.listing.title,
          })}
        </p>
      </header>
      <ReviewForm
        audience="host"
        bookingId={reservation.id}
        counterpartName={guest.firstName}
        initial={review.mine}
        deadline={
          review.deadline
            ? format.dateTime(new Date(review.deadline), { dateStyle: "medium", timeStyle: "short" })
            : ""
        }
        returnHref={`/host/reservations/${reservation.id}`}
      />
    </article>
  );
}
