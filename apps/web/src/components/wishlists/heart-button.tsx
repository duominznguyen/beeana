"use client";

import { HeartIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { apiFetch } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { SaveToListDialog } from "./save-to-list-dialog";
import { useSavedListings } from "./saved-listings-provider";

interface HeartButtonProps {
  listingId: string;
  listingTitle: string;
  /** overlay: nút tròn trên ảnh; inline: nút có chữ cạnh tiêu đề trang chi tiết */
  variant?: "overlay" | "inline";
}

/**
 * Thả tim (G6). Chưa đăng nhập thì sang trang đăng nhập rồi quay lại; chưa lưu thì chọn danh sách;
 * đã lưu thì bấm lần nữa để gỡ khỏi mọi danh sách.
 */
export function HeartButton({ listingId, listingTitle, variant = "overlay" }: HeartButtonProps) {
  const t = useTranslations("Wishlists");
  const router = useRouter();
  const { status, isSaved, ensureLoaded, setSaved } = useSavedListings();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const saved = status === "ready" && isSaved(listingId);

  useEffect(() => {
    void ensureLoaded();
  }, [ensureLoaded]);

  async function onClick() {
    const current = await ensureLoaded();
    if (current === "anonymous") {
      const next = `${window.location.pathname}${window.location.search}`;
      router.push({ pathname: "/login", query: { next } });
      return;
    }
    if (current !== "ready") {
      return;
    }
    if (!isSaved(listingId)) {
      setDialogOpen(true);
      return;
    }
    setPending(true);
    setSaved(listingId, false);
    try {
      await apiFetch(`/wishlists/saved/${listingId}`, { method: "DELETE" });
    } catch {
      setSaved(listingId, true);
    } finally {
      setPending(false);
    }
  }

  const label = saved ? t("unsave", { title: listingTitle }) : t("save", { title: listingTitle });
  const icon = (
    <HeartIcon
      aria-hidden="true"
      className={cn(
        variant === "overlay" ? "size-6 stroke-white stroke-2" : "size-4",
        saved ? "fill-primary text-primary" : variant === "overlay" ? "fill-black/40" : "",
        saved && variant === "overlay" && "stroke-white",
      )}
    />
  );

  return (
    <>
      {variant === "overlay" ? (
        <button
          type="button"
          aria-label={label}
          aria-pressed={saved}
          disabled={pending}
          onClick={onClick}
          className="flex size-10 items-center justify-center rounded-full outline-none transition-transform hover:scale-110 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-70"
        >
          {icon}
        </button>
      ) : (
        <Button variant="ghost" aria-pressed={saved} disabled={pending} onClick={onClick} className="underline-offset-4 hover:underline">
          {icon}
          <span>{saved ? t("saved") : t("saveShort")}</span>
          <span className="sr-only">{listingTitle}</span>
        </Button>
      )}
      {dialogOpen && (
        <SaveToListDialog
          listingId={listingId}
          onClose={() => setDialogOpen(false)}
          onSaved={() => {
            setSaved(listingId, true);
            setDialogOpen(false);
          }}
        />
      )}
    </>
  );
}
