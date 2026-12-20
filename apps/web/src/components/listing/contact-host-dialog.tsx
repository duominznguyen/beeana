"use client";

import { MESSAGE_MAX_LENGTH, startConversationSchema, type StartedConversation } from "@beeana/shared";
import { MessageCircleIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { FormError } from "@/components/forms/form-error";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextAreaField } from "@/components/forms/text-field";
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

/** Hỏi chủ nhà trước khi đặt: gửi tin đầu tiên rồi chuyển tới hội thoại */
export function ContactHostDialog({ listingId, hostName }: { listingId: string; hostName: string }) {
  const t = useTranslations("ListingPage");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [navigating, setNavigating] = useState(false);

  const form = useApiForm(startConversationSchema, async (data) => {
    const started = await apiFetch<StartedConversation>("/conversations", { method: "POST", json: data });
    setNavigating(true);
    router.push(`/messages/${started.conversationId}`);
  });
  const busy = form.pending || navigating;

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      <DialogTrigger render={<Button variant="outline" className="w-fit" />}>
        <MessageCircleIcon data-icon="inline-start" aria-hidden="true" />
        {t("contactHost")}
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={form.onSubmit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{t("contactHostTitle", { name: hostName })}</DialogTitle>
            <DialogDescription>{t("contactHostDescription")}</DialogDescription>
          </DialogHeader>
          <input type="hidden" name="listingId" value={listingId} />
          <FormError error={form.error} />
          <TextAreaField
            name="body"
            rows={5}
            maxLength={MESSAGE_MAX_LENGTH}
            label={t("contactHostLabel")}
            placeholder={t("contactHostPlaceholder")}
            error={form.fieldErrors.body}
          />
          <DialogFooter>
            <DialogClose render={<Button variant="outline" disabled={busy} />}>
              {t("contactHostCancel")}
            </DialogClose>
            <SubmitButton pending={busy}>{t("contactHostSend")}</SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
