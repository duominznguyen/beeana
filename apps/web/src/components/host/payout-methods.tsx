"use client";

import { PAYOUT_METHOD_LIMIT, payoutMethodSchema, type PayoutMethodDto } from "@beeana/shared";
import { LandmarkIcon, PlusIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { FormError } from "@/components/forms/form-error";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextField } from "@/components/forms/text-field";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useRouter } from "@/i18n/navigation";
import { apiFetch } from "@/lib/api/client";
import { useApiForm } from "@/lib/forms/use-api-form";

/**
 * Tài khoản nhận tiền của host (giả lập: chỉ 4 số cuối được lưu). Mọi thay đổi tải lại trang, vì thêm
 * tài khoản đầu tiên sẽ chi ngay các khoản đang giữ và số liệu thu nhập đổi theo.
 */
export function PayoutMethods({ methods }: { methods: PayoutMethodDto[] }) {
  const t = useTranslations("HostEarnings.methods");
  const full = methods.length >= PAYOUT_METHOD_LIMIT;

  return (
    <div className="flex flex-col gap-4">
      {methods.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="flex flex-col divide-y rounded-xl border">
          {methods.map((method) => (
            <MethodRow key={method.id} method={method} />
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <AddMethodDialog disabled={full} />
        {full && (
          <p className="text-sm text-muted-foreground">{t("limit", { count: PAYOUT_METHOD_LIMIT })}</p>
        )}
      </div>
    </div>
  );
}

function MethodRow({ method }: { method: PayoutMethodDto }) {
  const t = useTranslations("HostEarnings.methods");
  const router = useRouter();
  const [busy, setBusy] = useState<"default" | "remove" | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [refreshing, startRefresh] = useTransition();

  async function run(action: "default" | "remove") {
    setBusy(action);
    setError(null);
    try {
      await apiFetch(
        action === "default"
          ? `/host/payout-methods/${method.id}/default`
          : `/host/payout-methods/${method.id}`,
        { method: action === "default" ? "POST" : "DELETE" },
      );
      startRefresh(() => router.refresh());
    } catch (caught) {
      setError(caught);
    } finally {
      setBusy(null);
    }
  }

  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        <span
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted"
          aria-hidden="true"
        >
          <LandmarkIcon className="size-5" />
        </span>
        <div className="flex min-w-0 flex-col">
          <span className="flex flex-wrap items-center gap-2 font-medium">
            {method.bankName} ••••{method.accountLast4}
            {method.isDefault && <Badge variant="secondary">{t("default")}</Badge>}
          </span>
          <span className="truncate text-sm text-muted-foreground">{method.accountHolderName}</span>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {!method.isDefault && (
          <SubmitButton
            type="button"
            variant="outline"
            size="sm"
            pending={busy === "default"}
            disabled={busy !== null || refreshing}
            onClick={() => run("default")}
          >
            {t("makeDefault")}
          </SubmitButton>
        )}
        <AlertDialog>
          <AlertDialogTrigger
            render={<Button variant="ghost" size="sm" disabled={busy !== null || refreshing} />}
          >
            {t("remove")}
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {t("removeTitle", { bank: method.bankName, last4: method.accountLast4 })}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {method.isDefault ? t("removeDefaultDescription") : t("removeDescription")}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
              <Button variant="destructive" onClick={() => run("remove")} disabled={busy !== null}>
                {t("removeConfirm")}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
      {error !== null && (
        <div className="sm:basis-full">
          <FormError error={error} />
        </div>
      )}
    </li>
  );
}

function AddMethodDialog({ disabled }: { disabled: boolean }) {
  const t = useTranslations("HostEarnings.methods");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const form = useApiForm(payoutMethodSchema, async (data) => {
    await apiFetch<PayoutMethodDto>("/host/payout-methods", { method: "POST", json: data });
    startRefresh(() => {
      setOpen(false);
      router.refresh();
    });
  });
  const busy = form.pending || refreshing;

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      <DialogTrigger render={<Button variant="outline" disabled={disabled} />}>
        <PlusIcon data-icon="inline-start" aria-hidden="true" />
        {t("add")}
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={form.onSubmit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{t("addTitle")}</DialogTitle>
            <DialogDescription>{t("addDescription")}</DialogDescription>
          </DialogHeader>
          <FormError error={form.error} />
          <TextField
            name="bankName"
            label={t("bankName")}
            placeholder={t("bankNamePlaceholder")}
            autoComplete="off"
            error={form.fieldErrors.bankName}
          />
          <TextField
            name="accountHolderName"
            label={t("accountHolderName")}
            description={t("accountHolderNameHint")}
            autoComplete="off"
            error={form.fieldErrors.accountHolderName}
          />
          <TextField
            name="accountNumber"
            label={t("accountNumber")}
            description={t("accountNumberHint")}
            inputMode="numeric"
            autoComplete="off"
            error={form.fieldErrors.accountNumber}
          />
          <DialogFooter>
            <DialogClose render={<Button variant="outline" disabled={busy} />}>{t("cancel")}</DialogClose>
            <SubmitButton pending={busy}>{t("save")}</SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
