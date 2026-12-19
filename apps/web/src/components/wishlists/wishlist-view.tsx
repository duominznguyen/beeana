"use client";

import {
  WISHLIST_NAME_MAX_LENGTH,
  renameWishlistSchema,
  type ListingCard,
  type WishlistDetail,
  type WishlistShare,
} from "@beeana/shared";
import { CheckIcon, CopyIcon, HeartOffIcon, PencilIcon, Share2Icon, Trash2Icon, XIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { FormError } from "@/components/forms/form-error";
import { TextField } from "@/components/forms/text-field";
import { ListingTile } from "@/components/listing/listing-tile";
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
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Link, useRouter } from "@/i18n/navigation";
import { apiFetch } from "@/lib/api/client";
import { useJsonForm } from "@/lib/forms/use-json-form";
import { useSavedListings } from "./saved-listings-provider";

/** Một danh sách yêu thích của người đang xem: đổi tên, chia sẻ, xóa, gỡ từng chỗ ở */
export function WishlistView({ wishlist }: { wishlist: WishlistDetail }) {
  const t = useTranslations("Wishlists");
  const [name, setName] = useState(wishlist.name);
  const [shareToken, setShareToken] = useState(wishlist.shareToken);
  const [items, setItems] = useState(wishlist.items);
  const [removeError, setRemoveError] = useState<unknown>(null);
  const saved = useSavedListings();

  async function removeItem(listing: ListingCard) {
    setRemoveError(null);
    setItems((current) => current.filter((item) => item.id !== listing.id));
    try {
      await apiFetch(`/wishlists/${wishlist.id}/items/${listing.id}`, { method: "DELETE" });
      // Chỗ ở có thể vẫn nằm trong danh sách khác: hỏi lại trạng thái tim
      if (saved.status === "ready") {
        void saved.reload();
      }
    } catch (error) {
      setRemoveError(error);
      setItems((current) => (current.some((item) => item.id === listing.id) ? current : [listing, ...current]));
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <Link href="/wishlists" className="text-sm text-muted-foreground hover:underline">
            {t("backToLists")}
          </Link>
          <h1 className="text-3xl font-semibold tracking-tight break-words">{name}</h1>
          <p className="text-muted-foreground">{t("itemCount", { count: items.length })}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ShareDialog wishlistId={wishlist.id} shareToken={shareToken} onChange={setShareToken} />
          <RenameDialog wishlistId={wishlist.id} name={name} onRenamed={setName} />
          <DeleteDialog wishlistId={wishlist.id} name={name} />
        </div>
      </div>

      <FormError error={removeError} />

      {items.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-16 text-center">
          <HeartOffIcon className="size-10 text-muted-foreground" aria-hidden="true" />
          <h2 className="text-lg font-semibold">{t("emptyListTitle")}</h2>
          <p className="max-w-md text-sm text-muted-foreground">{t("emptyListHint")}</p>
          <Link href="/search" className={buttonVariants({ variant: "outline" })}>
            {t("explore")}
          </Link>
        </div>
      ) : (
        <ul className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((listing) => (
            <li key={listing.id}>
              <ListingTile
                listing={listing}
                href={`/rooms/${listing.id}`}
                action={
                  <button
                    type="button"
                    aria-label={t("removeFromList", { title: listing.title })}
                    onClick={() => removeItem(listing)}
                    className="flex size-8 items-center justify-center rounded-full bg-background/95 shadow-sm outline-none hover:bg-background focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <XIcon className="size-4" aria-hidden="true" />
                  </button>
                }
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ShareDialog({
  wishlistId,
  shareToken,
  onChange,
}: {
  wishlistId: string;
  shareToken: string | null;
  onChange: (token: string | null) => void;
}) {
  const t = useTranslations("Wishlists");
  const locale = useLocale();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [copied, setCopied] = useState(false);
  // Nội dung dialog chỉ hiện ở trình duyệt (khi mở), nhưng thân component cũng chạy khi render trên server
  const link =
    shareToken && typeof window !== "undefined"
      ? `${window.location.origin}/${locale}/wishlists/shared/${shareToken}`
      : null;

  async function toggle(enabled: boolean) {
    setPending(true);
    setError(null);
    setCopied(false);
    try {
      if (enabled) {
        const { shareToken: token } = await apiFetch<WishlistShare>(`/wishlists/${wishlistId}/share`, { method: "POST" });
        onChange(token);
      } else {
        await apiFetch(`/wishlists/${wishlistId}/share`, { method: "DELETE" });
        onChange(null);
      }
    } catch (caught) {
      setError(caught);
    } finally {
      setPending(false);
    }
  }

  async function copy() {
    if (!link) {
      return;
    }
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      // Trình duyệt không cho ghi clipboard: người dùng vẫn chọn và sao chép tay được
      setCopied(false);
    }
  }

  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" />}>
        <Share2Icon aria-hidden="true" />
        {t("share")}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("shareTitle")}</DialogTitle>
          <DialogDescription>{t("shareDescription")}</DialogDescription>
        </DialogHeader>
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="wishlist-share">{t("shareToggle")}</Label>
          <Switch id="wishlist-share" checked={shareToken !== null} disabled={pending} onCheckedChange={toggle} />
        </div>
        {link && (
          <div className="flex gap-2">
            <Input readOnly value={link} aria-label={t("shareLink")} onFocus={(event) => event.target.select()} />
            <Button variant="outline" onClick={copy} className="shrink-0">
              {copied ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
              {copied ? t("copied") : t("copy")}
            </Button>
          </div>
        )}
        {shareToken === null && <p className="text-sm text-muted-foreground">{t("shareOffHint")}</p>}
        <FormError error={error} />
      </DialogContent>
    </Dialog>
  );
}

function RenameDialog({
  wishlistId,
  name,
  onRenamed,
}: {
  wishlistId: string;
  name: string;
  onRenamed: (name: string) => void;
}) {
  const t = useTranslations("Wishlists");
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(name);
  const form = useJsonForm(renameWishlistSchema, async (data) => {
    await apiFetch(`/wishlists/${wishlistId}`, { method: "PATCH", json: data });
    onRenamed(data.name);
    setOpen(false);
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setValue(name);
        }
      }}
    >
      <DialogTrigger render={<Button variant="outline" />}>
        <PencilIcon aria-hidden="true" />
        {t("rename")}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void form.run({ name: value });
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("renameTitle")}</DialogTitle>
            <DialogDescription className="sr-only">{t("renameTitle")}</DialogDescription>
          </DialogHeader>
          <TextField
            name="name"
            label={t("name")}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            maxLength={WISHLIST_NAME_MAX_LENGTH}
            error={form.fieldErrors.name}
            autoFocus
          />
          <FormError error={form.error} />
          <DialogFooter>
            <Button type="submit" disabled={form.pending || value.trim() === ""}>
              {form.pending && <Spinner data-icon="inline-start" aria-hidden="true" />}
              {t("saveName")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteDialog({ wishlistId, name }: { wishlistId: string; name: string }) {
  const t = useTranslations("Wishlists");
  const router = useRouter();
  const saved = useSavedListings();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [navigating, startNavigation] = useTransition();

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/wishlists/${wishlistId}`, { method: "DELETE" });
      if (saved.status === "ready") {
        void saved.reload();
      }
      startNavigation(() => {
        router.push("/wishlists");
        router.refresh();
      });
    } catch (caught) {
      setError(caught);
      setBusy(false);
    }
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button variant="destructive" />}>
        <Trash2Icon aria-hidden="true" />
        {t("delete")}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("deleteTitle")}</AlertDialogTitle>
          <AlertDialogDescription>{t("deleteDescription", { name })}</AlertDialogDescription>
        </AlertDialogHeader>
        <FormError error={error} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy || navigating}>{t("cancel")}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={remove} disabled={busy || navigating}>
            {(busy || navigating) && <Spinner data-icon="inline-start" aria-hidden="true" />}
            {t("delete")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
