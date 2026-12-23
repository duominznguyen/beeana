"use client";

import { WISHLIST_NAME_MAX_LENGTH, createWishlistSchema, type WishlistSummary } from "@beeana/shared";
import { HeartIcon, PlusIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { FormError } from "@/components/forms/form-error";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { apiFetch } from "@/lib/api/client";
import { useJsonForm } from "@/lib/forms/use-json-form";

interface SaveToListDialogProps {
  listingId: string;
  onClose: () => void;
  onSaved: () => void;
}

/** Chọn danh sách để lưu listing, hoặc tạo danh sách mới (đã lưu luôn listing vào đó) */
export function SaveToListDialog({ listingId, onClose, onSaved }: SaveToListDialogProps) {
  const t = useTranslations("Wishlists");
  const [lists, setLists] = useState<WishlistSummary[] | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [savingTo, setSavingTo] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<unknown>(null);

  useEffect(() => {
    let cancelled = false;
    apiFetch<WishlistSummary[]>(`/wishlists?listingId=${listingId}`)
      .then((loaded) => {
        if (!cancelled) {
          setLists(loaded);
          setCreating(loaded.length === 0);
        }
      })
      .catch((error: unknown) => !cancelled && setLoadError(error));
    return () => {
      cancelled = true;
    };
  }, [listingId]);

  const form = useJsonForm(createWishlistSchema, async (data) => {
    await apiFetch("/wishlists", { method: "POST", json: data });
    onSaved();
  });

  async function saveTo(list: WishlistSummary) {
    setSavingTo(list.id);
    setSaveError(null);
    try {
      await apiFetch(`/wishlists/${list.id}/items/${listingId}`, { method: "PUT" });
      onSaved();
    } catch (error) {
      setSaveError(error);
      setSavingTo(null);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[85dvh] flex-col gap-0 p-0 sm:max-w-md">
        <DialogHeader className="border-b px-6 py-4">
          <DialogTitle>{creating ? t("createTitle") : t("saveTitle")}</DialogTitle>
          <DialogDescription>{creating ? t("createDescription") : t("saveDescription")}</DialogDescription>
        </DialogHeader>

        {creating ? (
          <form
            className="flex flex-col gap-4 px-6 py-5"
            onSubmit={(event) => {
              event.preventDefault();
              void form.run({ name, listingId });
            }}
          >
            <TextField
              name="name"
              label={t("name")}
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={WISHLIST_NAME_MAX_LENGTH}
              description={t("nameHint", { count: name.length, max: WISHLIST_NAME_MAX_LENGTH })}
              error={form.fieldErrors.name}
              autoFocus
            />
            <FormError error={form.error} />
            <DialogFooter className="-mx-6 -mb-5">
              {lists && lists.length > 0 && (
                <Button type="button" variant="ghost" onClick={() => setCreating(false)}>
                  {t("back")}
                </Button>
              )}
              <Button type="submit" disabled={form.pending || name.trim() === ""}>
                {form.pending && <Spinner data-icon="inline-start" />}
                {t("create")}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <div className="flex flex-col gap-3 overflow-y-auto px-6 py-5">
            {loadError !== null ? (
              <FormError error={loadError} />
            ) : lists === null ? (
              Array.from({ length: 3 }, (_, index) => <Skeleton key={index} className="h-16 rounded-xl" />)
            ) : (
              <>
                <FormError error={saveError} />
                <ul className="flex flex-col gap-2">
                  {lists.map((list) => (
                    <li key={list.id}>
                      <button
                        type="button"
                        disabled={savingTo !== null || list.containsListing}
                        onClick={() => saveTo(list)}
                        className="flex w-full items-center gap-3 rounded-xl p-2 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-default disabled:hover:bg-transparent"
                      >
                        <span className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
                          {list.coverPhotoUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element -- ảnh từ kho file
                            <img src={list.coverPhotoUrl} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
                          ) : (
                            <HeartIcon className="size-5 text-muted-foreground" aria-hidden="true" />
                          )}
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate font-medium">{list.name}</span>
                          <span className="text-sm text-muted-foreground">
                            {list.containsListing ? t("alreadySaved") : t("itemCount", { count: list.itemCount })}
                          </span>
                        </span>
                        {savingTo === list.id && <Spinner />}
                      </button>
                    </li>
                  ))}
                </ul>
                <Button variant="outline" size="lg" className="mt-2" onClick={() => setCreating(true)}>
                  <PlusIcon aria-hidden="true" />
                  {t("createNew")}
                </Button>
              </>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
