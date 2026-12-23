"use client";

import type { ListingPhotoDto } from "@beeana/shared";
import { GripIcon, ImageIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/** Năm ảnh đầu (một ảnh lớn, bốn ảnh nhỏ) và dialog xem tất cả ảnh */
export function PhotoGallery({ photos, title }: { photos: ListingPhotoDto[]; title: string }) {
  const t = useTranslations("ListingPage");
  const [open, setOpen] = useState(false);
  const [startAt, setStartAt] = useState<string | null>(null);
  const shown = photos.slice(0, 5);

  function openAt(id: string) {
    setStartAt(id);
    setOpen(true);
  }

  if (photos.length === 0) {
    return (
      <div className="flex aspect-video items-center justify-center rounded-2xl bg-muted text-muted-foreground">
        <ImageIcon className="size-12" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className="relative">
      <div className="grid aspect-[4/3] grid-cols-4 grid-rows-2 gap-2 overflow-hidden rounded-2xl sm:aspect-[2/1]">
        {shown.map((photo, index) => (
          <button
            key={photo.id}
            type="button"
            onClick={() => openAt(photo.id)}
            aria-label={t("openPhoto", { index: index + 1, total: photos.length })}
            className={cn(
              "group relative overflow-hidden bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset",
              index === 0 ? "col-span-4 row-span-2 sm:col-span-2" : "hidden sm:block",
              shown.length < 5 && index > 0 && "sm:col-span-2",
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- ảnh từ kho file */}
            <img
              src={photo.url}
              alt=""
              // Ảnh đầu là phần lớn nhất khi trang hiện ra (LCP): tải trước các ảnh khác
              loading={index === 0 ? "eager" : "lazy"}
              fetchPriority={index === 0 ? "high" : undefined}
              decoding="async"
              className="size-full object-cover transition-[filter] group-hover:brightness-90"
            />
          </button>
        ))}
      </div>
      <Button
        variant="outline"
        className="absolute right-4 bottom-4 bg-background shadow-sm"
        onClick={() => openAt(photos[0].id)}
      >
        <GripIcon aria-hidden="true" />
        {t("showAllPhotos", { count: photos.length })}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex h-[95dvh] max-w-[calc(100%-1rem)] flex-col gap-0 p-0 sm:max-w-4xl" closeLabel={t("closePhotos")}>
          <DialogHeader className="border-b px-6 py-4">
            <DialogTitle>{t("photosTitle")}</DialogTitle>
            <DialogDescription className="line-clamp-1">{title}</DialogDescription>
          </DialogHeader>
          <ul className="flex flex-1 flex-col gap-3 overflow-y-auto p-4 sm:p-6">
            {photos.map((photo, index) => (
              <li
                key={photo.id}
                ref={(element) => {
                  if (element && photo.id === startAt) {
                    element.scrollIntoView({ block: "start" });
                  }
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- ảnh từ kho file */}
                <img
                  src={photo.url}
                  alt={t("photoAlt", { index: index + 1, total: photos.length })}
                  loading="lazy"
                  decoding="async"
                  width={photo.width ?? undefined}
                  height={photo.height ?? undefined}
                  className="h-auto w-full rounded-xl bg-muted"
                />
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </div>
  );
}
