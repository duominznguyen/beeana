"use client";

import type { ConversationRole, SystemMessageData } from "@beeana/shared";
import { useFormatter, useTranslations } from "next-intl";
import { formatStayRange } from "@/lib/format/stay-range";
import { systemMessageText } from "@/lib/messages/system-message";
import type { NotificationFormatters } from "@/lib/notifications/message";

/** Câu của tin hệ thống theo người xem, định dạng ngày và tiền theo ngôn ngữ đang xem */
export function useSystemMessageText() {
  const t = useTranslations("Messages.system");
  const format = useFormatter();
  const formatters: NotificationFormatters = {
    stay: (checkIn, checkOut) => formatStayRange(format, checkIn, checkOut),
    instant: (iso) => format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" }),
    money: (amount, currency) => format.number(amount, { style: "currency", currency }),
  };
  return (data: SystemMessageData, viewer: ConversationRole, counterpartName: string) => {
    const { key, values } = systemMessageText(data, viewer, counterpartName, formatters);
    return t(key, values);
  };
}
