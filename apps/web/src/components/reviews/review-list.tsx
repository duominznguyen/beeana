"use client";

import type { Paginated, PublicReview } from "@beeana/shared";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { FormError } from "@/components/forms/form-error";
import { SubmitButton } from "@/components/forms/submit-button";
import { apiFetch } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { PublicReviewCard } from "./review-card";

interface ReviewListProps {
  /** Trang đầu, tải sẵn trên server */
  initial: Paginated<PublicReview>;
  /** Endpoint của danh sách (có thể kèm query), vd "/listings/{id}/reviews" */
  endpoint: string;
  responderName: string;
  showListing?: boolean;
  /** Số cột từ màn hình vừa trở lên */
  columns?: 1 | 2;
  /** Người đang xem (null: chưa đăng nhập): được báo cáo bài của người khác */
  viewerId?: string | null;
}

/** Danh sách đánh giá đã công bố; "Xem thêm" tải tiếp các trang sau */
export function ReviewList({
  initial,
  endpoint,
  responderName,
  showListing,
  columns = 2,
  viewerId = null,
}: ReviewListProps) {
  const t = useTranslations("Reviews");
  const [source, setSource] = useState(initial);
  const [items, setItems] = useState(initial.items);
  const [cursor, setCursor] = useState(initial.nextCursor);
  // Server gửi trang đầu mới (tải lại trang): bắt đầu lại từ đó
  if (source !== initial) {
    setSource(initial);
    setItems(initial.items);
    setCursor(initial.nextCursor);
  }
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function loadMore() {
    if (!cursor) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const separator = endpoint.includes("?") ? "&" : "?";
      const page = await apiFetch<Paginated<PublicReview>>(
        `${endpoint}${separator}cursor=${encodeURIComponent(cursor)}`,
      );
      setItems((current) => [
        ...current,
        ...page.items.filter((item) => !current.some((c) => c.id === item.id)),
      ]);
      setCursor(page.nextCursor);
    } catch (caught) {
      setError(caught);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <ul className={cn("grid grid-cols-1 gap-x-12 gap-y-10", columns === 2 && "md:grid-cols-2")}>
        {items.map((review) => (
          <li key={review.id}>
            <PublicReviewCard
              review={review}
              responderName={responderName}
              showListing={showListing}
              reportable={viewerId !== null && viewerId !== review.author.id}
            />
          </li>
        ))}
      </ul>
      <FormError error={error} />
      {cursor && (
        <div>
          <SubmitButton type="button" variant="outline" pending={loading} onClick={loadMore}>
            {t("more")}
          </SubmitButton>
        </div>
      )}
    </div>
  );
}
