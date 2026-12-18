"use client";

import {
  IMAGE_CONTENT_TYPES,
  LISTING_PHOTOS_MAX,
  LISTING_PHOTOS_MIN,
  LISTING_PHOTO_MAX_BYTES,
  listingPhotoUploadSchema,
  type ListingDetail,
  type ListingPhotoDto,
} from "@beeana/shared";
import { ArrowLeftIcon, ArrowRightIcon, ImagePlusIcon, StarIcon, Trash2Icon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState, type DragEvent } from "react";
import { FormError } from "@/components/forms/form-error";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { apiFetch } from "@/lib/api/client";
import { useValidationMessage } from "@/lib/forms/messages";
import { readImageSize, uploadImage } from "@/lib/uploads/upload-image";
import { cn } from "@/lib/utils";
import { FieldMessage, StepForm, type SaveIntent } from "./step-form";

const ACCEPT = IMAGE_CONTENT_TYPES.join(",");

/**
 * Ảnh chỗ ở: chọn hoặc kéo thả nhiều ảnh, mỗi ảnh đi thẳng lên kho file rồi được gắn vào listing.
 * Ảnh đầu tiên là ảnh bìa; thứ tự mới được lưu khi bấm "Tiếp theo" hoặc "Lưu và thoát".
 */
export function PhotosStep({ listing }: { listing: ListingDetail }) {
  const t = useTranslations("Wizard.photos");
  const validationMessage = useValidationMessage();
  const inputRef = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState<ListingPhotoDto[]>(listing.photos);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [uploadError, setUploadError] = useState<unknown>(null);
  const [rejected, setRejected] = useState<string[]>([]);
  const [busyPhoto, setBusyPhoto] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [minimumError, setMinimumError] = useState(false);
  const uploading = progress !== null;

  async function addFiles(files: File[]) {
    if (uploading || files.length === 0) {
      return;
    }
    setUploadError(null);
    const invalid: string[] = [];
    const valid = files.filter((file) => {
      const parsed = listingPhotoUploadSchema.safeParse({ contentType: file.type, size: file.size });
      if (!parsed.success) {
        invalid.push(`${file.name}: ${validationMessage(parsed.error.issues[0]?.message)}`);
      }
      return parsed.success;
    });
    const room = LISTING_PHOTOS_MAX - photos.length;
    if (valid.length > room) {
      invalid.push(t("tooMany", { max: LISTING_PHOTOS_MAX }));
    }
    setRejected(invalid);
    const queue = valid.slice(0, Math.max(0, room));
    if (queue.length === 0) {
      return;
    }

    setProgress({ done: 0, total: queue.length });
    try {
      for (const [index, file] of queue.entries()) {
        const key = await uploadImage(`/host/listings/${listing.id}/photos/uploads`, file);
        const size = await readImageSize(file);
        const detail = await apiFetch<ListingDetail>(`/host/listings/${listing.id}/photos`, {
          method: "POST",
          json: { key, ...size },
        });
        // Giữ thứ tự host đang sắp (chưa lưu), thêm ảnh mới vào cuối
        setPhotos((current) => [
          ...current,
          ...detail.photos.filter((photo) => !current.some((item) => item.id === photo.id)),
        ]);
        setProgress({ done: index + 1, total: queue.length });
      }
      setMinimumError(false);
    } catch (caught) {
      setUploadError(caught);
    } finally {
      setProgress(null);
    }
  }

  async function remove(photo: ListingPhotoDto) {
    setBusyPhoto(photo.id);
    setUploadError(null);
    try {
      await apiFetch(`/host/listings/${listing.id}/photos/${photo.id}`, { method: "DELETE" });
      setPhotos((current) => current.filter((item) => item.id !== photo.id));
    } catch (caught) {
      setUploadError(caught);
    } finally {
      setBusyPhoto(null);
    }
  }

  function move(index: number, to: number) {
    setPhotos((current) => {
      const next = [...current];
      const [photo] = next.splice(index, 1);
      next.splice(to, 0, photo);
      return next;
    });
  }

  async function save(intent: SaveIntent): Promise<boolean> {
    if (uploading) {
      return false;
    }
    if (intent === "next" && photos.length < LISTING_PHOTOS_MIN) {
      setMinimumError(true);
      return false;
    }
    setMinimumError(false);
    setError(null);
    if (photos.length === 0) {
      return true;
    }
    setSaving(true);
    try {
      await apiFetch(`/host/listings/${listing.id}/photos/order`, {
        method: "PUT",
        json: { photoIds: photos.map((photo) => photo.id) },
      });
      return true;
    } catch (caught) {
      setError(caught);
      return false;
    } finally {
      setSaving(false);
    }
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    void addFiles([...event.dataTransfer.files]);
  }

  return (
    <StepForm
      listing={listing}
      step="photos"
      title={t("title")}
      description={t("description", { min: LISTING_PHOTOS_MIN })}
      onSave={save}
      pending={saving || uploading}
      error={error}
    >
      <label
        onDragOver={(event) => event.preventDefault()}
        onDrop={onDrop}
        className={cn(
          "flex cursor-pointer flex-col items-center gap-3 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors hover:border-foreground/40 has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
          uploading && "pointer-events-none opacity-70",
        )}
      >
        {uploading ? (
          <Spinner className="size-8" aria-hidden="true" />
        ) : (
          <ImagePlusIcon className="size-8 text-muted-foreground" aria-hidden="true" />
        )}
        <span className="font-medium">
          {uploading ? t("uploading", { done: progress.done, total: progress.total }) : t("pick")}
        </span>
        <span className="text-sm text-muted-foreground">
          {t("hint", { maxMb: LISTING_PHOTO_MAX_BYTES / 1024 / 1024, max: LISTING_PHOTOS_MAX })}
        </span>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          multiple
          className="sr-only"
          disabled={uploading}
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = "";
            void addFiles(files);
          }}
        />
      </label>

      <FormError error={uploadError} />
      {rejected.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm text-destructive" role="alert">
          {rejected.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}

      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {t("count", { count: photos.length, min: LISTING_PHOTOS_MIN })}
        </p>
        <FieldMessage message={minimumError ? t("needMore", { min: LISTING_PHOTOS_MIN }) : undefined} />
      </div>

      {photos.length > 0 && (
        <ol className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {photos.map((photo, index) => (
            <li
              key={photo.id}
              className={cn("group relative overflow-hidden rounded-xl border", index === 0 && "col-span-2 row-span-2")}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- ảnh từ kho file, không qua tối ưu ảnh của Next */}
              <img
                src={photo.url}
                alt={t("photoAlt", { number: index + 1 })}
                className="aspect-4/3 size-full object-cover"
              />
              {index === 0 && <Badge className="absolute top-2 left-2">{t("cover")}</Badge>}
              <div className="absolute inset-x-2 bottom-2 flex justify-end gap-1">
                {index > 0 && (
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="secondary"
                    onClick={() => move(index, 0)}
                    aria-label={t("makeCover")}
                    title={t("makeCover")}
                  >
                    <StarIcon aria-hidden="true" />
                  </Button>
                )}
                <Button
                  type="button"
                  size="icon-sm"
                  variant="secondary"
                  disabled={index === 0}
                  onClick={() => move(index, index - 1)}
                  aria-label={t("moveBefore")}
                  title={t("moveBefore")}
                >
                  <ArrowLeftIcon aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="secondary"
                  disabled={index === photos.length - 1}
                  onClick={() => move(index, index + 1)}
                  aria-label={t("moveAfter")}
                  title={t("moveAfter")}
                >
                  <ArrowRightIcon aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="destructive"
                  disabled={busyPhoto !== null}
                  onClick={() => void remove(photo)}
                  aria-label={t("remove")}
                  title={t("remove")}
                >
                  {busyPhoto === photo.id ? <Spinner aria-hidden="true" /> : <Trash2Icon aria-hidden="true" />}
                </Button>
              </div>
            </li>
          ))}
        </ol>
      )}
    </StepForm>
  );
}
