"use client";

import { MessageCircleIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { useUnreadConversations } from "@/lib/messages/unread-store";

/** Lối vào hộp thư của khách trên header, kèm số hội thoại chưa đọc (cập nhật realtime) */
export function MessagesButton() {
  const t = useTranslations("Header");
  const { guest } = useUnreadConversations();

  return (
    <Link
      href="/messages"
      aria-label={t("unreadMessages", { count: guest })}
      className={buttonVariants({ variant: "ghost", size: "icon-lg", className: "relative rounded-full" })}
    >
      <MessageCircleIcon className="size-5" aria-hidden="true" />
      {guest > 0 && (
        <span
          aria-hidden="true"
          className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[0.65rem] font-semibold text-white"
        >
          {guest > 9 ? "9+" : guest}
        </span>
      )}
    </Link>
  );
}
