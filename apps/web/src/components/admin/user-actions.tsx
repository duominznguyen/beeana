"use client";

import { suspendUserSchema, type UserRole, type UserStatus } from "@beeana/shared";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FormError } from "@/components/forms/form-error";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextAreaField } from "@/components/forms/text-field";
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
import { apiFetch } from "@/lib/api/client";
import { useApiForm } from "@/lib/forms/use-api-form";

interface UserActionsProps {
  user: { id: string; name: string; role: UserRole; status: UserStatus };
}

/** Khóa/mở khóa và cấp/thu quyền admin. Mỗi thao tác được ghi vào lịch sử (AuditLog). */
export function UserActions({ user }: UserActionsProps) {
  const t = useTranslations("Admin.actions");
  const base = `/admin/users/${user.id}`;

  return (
    <div className="flex flex-wrap gap-2">
      {user.status === "ACTIVE" ? (
        <SuspendDialog user={user} />
      ) : (
        <ConfirmDialog
          endpoint={`${base}/unsuspend`}
          trigger={t("unsuspend")}
          title={t("unsuspendTitle", { name: user.name })}
          description={t("unsuspendDescription")}
          confirm={t("unsuspendConfirm")}
        />
      )}
      {user.role === "USER" ? (
        <ConfirmDialog
          endpoint={`${base}/grant-admin`}
          trigger={t("grantAdmin")}
          title={t("grantAdminTitle", { name: user.name })}
          description={t("grantAdminDescription")}
          confirm={t("grantAdminConfirm")}
        />
      ) : (
        <ConfirmDialog
          endpoint={`${base}/revoke-admin`}
          trigger={t("revokeAdmin")}
          title={t("revokeAdminTitle", { name: user.name })}
          description={t("revokeAdminDescription")}
          confirm={t("revokeAdminConfirm")}
          destructive
        />
      )}
    </div>
  );
}

/** Đóng hộp thoại rồi tải lại dữ liệu trang (trạng thái, lịch sử) */
function useDone(setOpen: (open: boolean) => void) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  return {
    refreshing,
    done: () =>
      startRefresh(() => {
        setOpen(false);
        router.refresh();
      }),
  };
}

function SuspendDialog({ user }: UserActionsProps) {
  const t = useTranslations("Admin.actions");
  const [open, setOpen] = useState(false);
  const { refreshing, done } = useDone(setOpen);

  const form = useApiForm(suspendUserSchema, async (data) => {
    await apiFetch(`/admin/users/${user.id}/suspend`, { method: "POST", json: data });
    done();
  });

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={<Button variant="destructive" />}>{t("suspend")}</AlertDialogTrigger>
      <AlertDialogContent>
        <form onSubmit={form.onSubmit} noValidate className="grid gap-4">
          <AlertDialogHeader>
            <AlertDialogTitle>{t("suspendTitle", { name: user.name })}</AlertDialogTitle>
            <AlertDialogDescription>{t("suspendDescription")}</AlertDialogDescription>
          </AlertDialogHeader>
          <FormError error={form.error} />
          <TextAreaField
            name="reason"
            rows={3}
            maxLength={500}
            label={t("reason")}
            description={t("reasonHint")}
            error={form.fieldErrors.reason}
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={form.pending || refreshing}>{t("cancel")}</AlertDialogCancel>
            <SubmitButton variant="destructive" pending={form.pending || refreshing}>
              {t("suspendConfirm")}
            </SubmitButton>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}

interface ConfirmDialogProps {
  endpoint: string;
  trigger: string;
  title: string;
  description: string;
  confirm: string;
  destructive?: boolean;
}

function ConfirmDialog({ endpoint, trigger, title, description, confirm, destructive }: ConfirmDialogProps) {
  const t = useTranslations("Admin.actions");
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const { refreshing, done } = useDone(setOpen);
  const busy = pending || refreshing;

  async function run() {
    setPending(true);
    setError(null);
    try {
      await apiFetch(endpoint, { method: "POST" });
      done();
    } catch (caught) {
      setError(caught);
    } finally {
      setPending(false);
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={<Button variant="outline" />}>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <FormError error={error} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{t("cancel")}</AlertDialogCancel>
          <AlertDialogAction variant={destructive ? "destructive" : "default"} onClick={run} disabled={busy}>
            {busy && <Spinner data-icon="inline-start" aria-hidden="true" />}
            {confirm}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
