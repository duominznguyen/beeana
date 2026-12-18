"use client";

import type { HostListingSummary } from "@beeana/shared";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { FormError } from "@/components/forms/form-error";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useRouter } from "@/i18n/navigation";
import { apiFetch } from "@/lib/api/client";

type Action = "unlist" | "relist" | "delete";

/** Tạm ẩn, hiện lại hoặc xóa (chỉ listing chưa từng được duyệt) một chỗ ở */
export function ListingActions({ listing }: { listing: HostListingSummary }) {
  const t = useTranslations("HostListings.actions");
  const router = useRouter();
  const [running, setRunning] = useState<Action | null>(null);
  const [refreshing, startRefresh] = useTransition();
  const [error, setError] = useState<unknown>(null);
  const [open, setOpen] = useState(false);
  const busy = running !== null || refreshing;

  async function run(action: Action) {
    setRunning(action);
    setError(null);
    try {
      await apiFetch(
        action === "delete" ? `/host/listings/${listing.id}` : `/host/listings/${listing.id}/${action}`,
        { method: action === "delete" ? "DELETE" : "POST" },
      );
      startRefresh(() => {
        setOpen(false);
        router.refresh();
      });
    } catch (caught) {
      setError(caught);
    } finally {
      setRunning(null);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {(listing.status === "PUBLISHED" || listing.status === "APPROVED") && (
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => run("unlist")}>
            {running === "unlist" && <Spinner data-icon="inline-start" aria-hidden="true" />}
            {t("unlist")}
          </Button>
        )}
        {listing.status === "UNLISTED" && (
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => run("relist")}>
            {running === "relist" && <Spinner data-icon="inline-start" aria-hidden="true" />}
            {t("relist")}
          </Button>
        )}
        {(listing.status === "DRAFT" || listing.status === "REJECTED") && (
          <AlertDialog open={open} onOpenChange={setOpen}>
            <AlertDialogTrigger render={<Button variant="ghost" size="sm" className="text-destructive" />}>
              {t("delete")}
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t("deleteTitle")}</AlertDialogTitle>
                <AlertDialogDescription>{t("deleteDescription")}</AlertDialogDescription>
              </AlertDialogHeader>
              <FormError error={open ? error : null} />
              <AlertDialogFooter>
                <AlertDialogCancel disabled={busy}>{t("cancel")}</AlertDialogCancel>
                <AlertDialogAction variant="destructive" disabled={busy} onClick={() => run("delete")}>
                  {busy && <Spinner data-icon="inline-start" aria-hidden="true" />}
                  {t("deleteConfirm")}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>
      {!open && <FormError error={error} />}
    </div>
  );
}
