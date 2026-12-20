"use client";

import { bookingPath, type ConversationRole, type SystemMessageData } from "@beeana/shared";
import { CalendarDaysIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useSystemMessageText } from "./use-system-message-text";

interface SystemMessageProps {
  data: SystemMessageData;
  viewer: ConversationRole;
  counterpartName: string;
  time: string;
  createdAt: string;
}

/** Sự kiện đặt phòng trong hội thoại (gửi yêu cầu, xác nhận, hủy…), ở giữa, kèm link tới đặt phòng */
export function SystemMessage({ data, viewer, counterpartName, time, createdAt }: SystemMessageProps) {
  const t = useTranslations("Messages");
  const text = useSystemMessageText();

  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center gap-1.5 rounded-xl border bg-muted/40 px-4 py-3 text-center text-sm">
      <CalendarDaysIcon className="size-4 text-muted-foreground" aria-hidden="true" />
      <p>{text(data, viewer, counterpartName)}</p>
      {data.reason && (
        <p className="text-muted-foreground [overflow-wrap:anywhere]">
          {t("reason", { reason: data.reason })}
        </p>
      )}
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <time dateTime={createdAt}>{time}</time>
        <span aria-hidden="true">·</span>
        <Link
          href={bookingPath(viewer, data.bookingId)}
          className="font-medium text-foreground underline-offset-4 hover:underline"
        >
          {t("viewBooking")}
        </Link>
      </p>
    </div>
  );
}
