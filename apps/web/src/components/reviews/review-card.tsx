import {
  REVIEW_CATEGORIES,
  type BookingReview,
  type PublicReview,
  type ReviewResponse,
} from "@beeana/shared";
import { FlagIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { ReportDialog } from "@/components/reports/report-dialog";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/user-avatar";
import { Link } from "@/i18n/navigation";
import { StarRating } from "./star-rating";

/** Lời trả lời công khai của host dưới bài khách viết */
function ResponseBlock({ response, label }: { response: ReviewResponse; label: string }) {
  const format = useFormatter();
  return (
    <div className="flex flex-col gap-1 border-l-2 pl-4">
      <p className="text-sm font-medium">
        {label}
        <span className="font-normal text-muted-foreground">
          {" · "}
          {format.dateTime(new Date(response.respondedAt), { month: "long", year: "numeric" })}
        </span>
      </p>
      <p className="whitespace-pre-line text-sm text-pretty">{response.body}</p>
    </div>
  );
}

interface PublicReviewCardProps {
  review: PublicReview;
  /** Tên host, để ghi "Phản hồi của …" */
  responderName: string;
  /** Hiện chỗ ở được đánh giá (ở trang hồ sơ, nơi có bài về nhiều chỗ ở) */
  showListing?: boolean;
  /** Người xem đã đăng nhập và không phải tác giả: được báo cáo bài này (C7) */
  reportable?: boolean;
}

/** Một đánh giá đã công bố: tác giả, tháng ở, số sao, nhận xét, lời trả lời của host */
export function PublicReviewCard({
  review,
  responderName,
  showListing = false,
  reportable = false,
}: PublicReviewCardProps) {
  const t = useTranslations("Reviews");
  const format = useFormatter();
  const month = format.dateTime(new Date(`${review.stayMonth}-01T00:00:00Z`), {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  return (
    <article className="flex flex-col gap-3">
      <header className="flex items-center gap-3">
        <Link
          href={`/users/${review.author.id}`}
          className="rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          aria-label={review.author.firstName}
        >
          <UserAvatar user={review.author} />
        </Link>
        <div className="flex min-w-0 flex-col">
          <span className="font-medium">{review.author.firstName}</span>
          <span className="truncate text-sm text-muted-foreground">
            {t("stayMonth", { month })}
            {showListing && (
              <>
                {" · "}
                <Link href={`/rooms/${review.listing.id}`} className="underline-offset-4 hover:underline">
                  {review.listing.title}
                </Link>
              </>
            )}
          </span>
        </div>
        {reportable && (
          <ReportDialog
            targetType="REVIEW"
            targetId={review.id}
            trigger={
              <Button
                variant="ghost"
                size="icon-sm"
                className="ml-auto shrink-0 text-muted-foreground"
                aria-label={t("report", { name: review.author.firstName })}
              />
            }
          >
            <FlagIcon aria-hidden="true" />
          </ReportDialog>
        )}
      </header>
      <StarRating value={review.overallRating} label={t("outOfFive", { rating: review.overallRating })} />
      <p className="whitespace-pre-line text-pretty">{review.comment}</p>
      {review.response && (
        <ResponseBlock response={review.response} label={t("responseFrom", { name: responderName })} />
      )}
    </article>
  );
}

interface BookingReviewCardProps {
  review: BookingReview;
  title: string;
  /** "Phản hồi của …" khi bài có lời trả lời */
  responseLabel: string;
  /** Thêm vào cuối thẻ, vd ô trả lời của host */
  children?: ReactNode;
}

/**
 * Một bài trong trang chuyến đi/đặt phòng: người trong cuộc thấy cả điểm từng tiêu chí.
 * Bài bị admin ẩn (A7): tác giả vẫn đọc được bài mình kèm lời báo; bài của bên kia chỉ còn lời báo.
 */
export function BookingReviewCard({ review, title, responseLabel, children }: BookingReviewCardProps) {
  const t = useTranslations("Reviews");
  const format = useFormatter();
  const redacted = review.hidden && review.comment === "";

  return (
    <article className="flex flex-col gap-3 rounded-xl border p-4 sm:p-5">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-medium">{title}</h3>
        {!redacted && (
          <StarRating value={review.overallRating} label={t("outOfFive", { rating: review.overallRating })} />
        )}
      </header>
      {review.hidden && (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
          {t(redacted ? "hiddenTheirs" : "hiddenMine")}
        </p>
      )}
      {redacted ? null : (
        <>
          {review.categories && (
            <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
              {REVIEW_CATEGORIES.map((category) => (
                <div key={category} className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">{t(`category.${category}`)}</dt>
                  <dd className="tabular-nums">{format.number(review.categories![category])}</dd>
                </div>
              ))}
            </dl>
          )}
          <p className="whitespace-pre-line text-sm text-pretty">{review.comment}</p>
          {review.response && <ResponseBlock response={review.response} label={responseLabel} />}
        </>
      )}
      {children}
    </article>
  );
}
