"use client";

import { LISTING_STEPS, listingStepNumber, type ListingDetail, type ListingStep } from "@beeana/shared";
import { ArrowLeftIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTransition, type FormEvent, type ReactNode } from "react";
import { FormError } from "@/components/forms/form-error";
import { Button, buttonVariants } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { Link, useRouter } from "@/i18n/navigation";

export type SaveIntent = "next" | "exit";

/** Đường dẫn tới một bước của wizard */
export function stepHref(listingId: string, step: ListingStep) {
  return `/host/listings/${listingId}/edit/${step}`;
}

interface StepFormProps {
  listing: ListingDetail;
  step: ListingStep;
  title: ReactNode;
  description?: ReactNode;
  /** Lưu bước hiện tại; trả về false nếu chưa lưu được (lỗi đã hiện trong form) */
  onSave: (intent: SaveIntent) => Promise<boolean>;
  pending: boolean;
  error?: unknown;
  /** Nhãn nút chính thay cho "Tiếp theo" (bước cuối) */
  nextLabel?: ReactNode;
  /** Sau khi lưu ở bước cuối thì đi đâu (mặc định danh sách chỗ ở) */
  finishHref?: string;
  children: ReactNode;
}

/**
 * Khung chung của mỗi bước (H1): tiêu đề, nội dung, thanh tiến độ và các nút điều hướng.
 * "Tiếp theo" lưu nháp rồi sang bước sau; "Lưu và thoát" lưu nháp rồi về danh sách chỗ ở.
 */
export function StepForm({
  listing,
  step,
  title,
  description,
  onSave,
  pending,
  error,
  nextLabel,
  finishHref = "/host/listings",
  children,
}: StepFormProps) {
  const t = useTranslations("Wizard");
  const router = useRouter();
  const [navigating, startNavigation] = useTransition();
  const busy = pending || navigating;
  const number = listingStepNumber(step);
  const previous = LISTING_STEPS[number - 2];
  const next = LISTING_STEPS[number];

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const intent: SaveIntent = submitter?.value === "exit" ? "exit" : "next";
    if (!(await onSave(intent))) {
      return;
    }
    const target = intent === "exit" || !next ? finishHref : stepHref(listing.id, next);
    startNavigation(() => router.push(target));
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-1 flex-col">
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-muted-foreground">
            {t("stepOf", { step: number, total: LISTING_STEPS.length })}
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
          {description && <p className="text-muted-foreground">{description}</p>}
        </div>
        <FormError error={error} />
        {children}
      </div>

      <div className="sticky bottom-0 border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <Progress value={(number / LISTING_STEPS.length) * 100} aria-label={t("progress")} className="gap-0" />
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {previous ? (
            <Link href={stepHref(listing.id, previous)} className={buttonVariants({ variant: "ghost" })}>
              <ArrowLeftIcon data-icon="inline-start" aria-hidden="true" />
              {t("back")}
            </Link>
          ) : (
            <Link href="/host/listings" className={buttonVariants({ variant: "ghost" })}>
              <ArrowLeftIcon data-icon="inline-start" aria-hidden="true" />
              {t("toListings")}
            </Link>
          )}
          <div className="flex items-center gap-2">
            {next && (
              <Button type="submit" name="intent" value="exit" variant="outline" disabled={busy}>
                {t("saveAndExit")}
              </Button>
            )}
            <Button type="submit" name="intent" value="next" disabled={busy} aria-busy={busy || undefined}>
              {busy && <Spinner data-icon="inline-start" aria-hidden="true" />}
              {nextLabel ?? t("next")}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}

/** Lỗi của một trường trong wizard, dịch từ key "Validation" */
export function FieldMessage({ id, message }: { id?: string; message?: string }) {
  if (!message) {
    return null;
  }
  return (
    <p id={id} role="alert" className="text-sm text-destructive">
      {message}
    </p>
  );
}
