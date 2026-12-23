"use client";

import { REVIEW_MAX_RATING } from "@beeana/shared";
import { StarIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, type ReactNode } from "react";
import { useValidationMessage } from "@/lib/forms/messages";
import { cn } from "@/lib/utils";

const STARS = Array.from({ length: REVIEW_MAX_RATING }, (_, index) => index + 1);

interface StarRatingInputProps {
  name: string;
  legend: ReactNode;
  description?: ReactNode;
  defaultValue?: number;
  /** Key dịch của lỗi (namespace "Validation") */
  error?: string;
  size?: "default" | "lg";
}

/**
 * Chấm 1–5 sao bằng một nhóm radio thật (gửi qua FormData, dùng được với useApiForm): phím mũi tên
 * đổi số sao như mọi nhóm radio, rê chuột lên sao để xem trước.
 */
export function StarRatingInput({
  name,
  legend,
  description,
  defaultValue,
  error,
  size = "default",
}: StarRatingInputProps) {
  const t = useTranslations("Reviews");
  const [value, setValue] = useState(defaultValue ?? 0);
  const [hover, setHover] = useState(0);
  // Chọn sao sau khi báo lỗi thì lỗi đó không còn đúng: ẩn đi cho tới lần gửi sau
  const [dismissed, setDismissed] = useState<string>();
  const message = useValidationMessage()(error === dismissed ? undefined : error);
  const id = useId();
  const shown = hover || value;

  return (
    <fieldset
      className="flex flex-col gap-1.5"
      aria-describedby={
        [description && `${id}-description`, message && `${id}-error`].filter(Boolean).join(" ") || undefined
      }
    >
      <legend className={cn("font-medium", size === "lg" ? "text-base" : "text-sm")}>{legend}</legend>
      {description && (
        <p id={`${id}-description`} className="-mt-1 text-sm text-muted-foreground">
          {description}
        </p>
      )}
      <div className="flex items-center gap-2">
        <div className="-ml-1 flex" onMouseLeave={() => setHover(0)}>
          {STARS.map((star) => (
            <label
              key={star}
              className="cursor-pointer rounded-md p-1 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50"
              onMouseEnter={() => setHover(star)}
            >
              <input
                type="radio"
                name={name}
                value={star}
                checked={value === star}
                onChange={() => {
                  setValue(star);
                  setDismissed(error);
                }}
                className="sr-only"
              />
              <StarIcon
                aria-hidden="true"
                className={cn(
                  "transition-colors",
                  size === "lg" ? "size-8" : "size-6",
                  star <= shown ? "fill-foreground text-foreground" : "text-muted-foreground/50",
                )}
              />
              <span className="sr-only">{t("stars", { count: star })}</span>
            </label>
          ))}
        </div>
        {shown > 0 && (
          <span className="text-sm text-muted-foreground" aria-hidden="true">
            {t(`ratingLabel.${shown}` as "ratingLabel.1")}
          </span>
        )}
      </div>
      {message && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {message}
        </p>
      )}
    </fieldset>
  );
}
