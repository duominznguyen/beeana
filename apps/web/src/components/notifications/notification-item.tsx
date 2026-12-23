"use client";

import { notificationPath, type NotificationDto } from "@beeana/shared";
import {
  AwardIcon,
  BanknoteIcon,
  BellIcon,
  CalendarDaysIcon,
  HouseIcon,
  IdCardIcon,
  MessageCircleIcon,
  StarIcon,
} from "lucide-react";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { apiFetch } from "@/lib/api/client";
import { formatStayRange } from "@/lib/format/stay-range";
import { notificationMessage, type NotificationFormatters } from "@/lib/notifications/message";
import { cn } from "@/lib/utils";

/** Báo cho chuông trên header biết số chưa đọc vừa đổi (đọc ở trang thông báo, hoặc ở popover) */
export const NOTIFICATIONS_CHANGED_EVENT = "beeana:notifications-changed";

export function notifyNotificationsChanged() {
  window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));
}

/** Đánh dấu đã đọc, không chờ: lỗi thì lần tải sau vẫn hiện là chưa đọc */
export function markNotificationRead(notification: NotificationDto) {
  if (notification.readAt === null) {
    void apiFetch(`/notifications/${notification.id}/read`, { method: "POST" })
      .then(notifyNotificationsChanged)
      .catch(() => undefined);
  }
}

function NotificationIcon({ type }: { type: NotificationDto["type"] }) {
  const className = "size-4";
  if (type.startsWith("BOOKING_")) {
    return <CalendarDaysIcon className={className} aria-hidden="true" />;
  }
  if (type.startsWith("IDENTITY_")) {
    return <IdCardIcon className={className} aria-hidden="true" />;
  }
  if (type.startsWith("LISTING_")) {
    return <HouseIcon className={className} aria-hidden="true" />;
  }
  if (type === "NEW_MESSAGE") {
    return <MessageCircleIcon className={className} aria-hidden="true" />;
  }
  if (type.startsWith("REVIEW_")) {
    return <StarIcon className={className} aria-hidden="true" />;
  }
  if (type === "PAYOUT_PAID") {
    return <BanknoteIcon className={className} aria-hidden="true" />;
  }
  if (type.startsWith("SUPERHOST_")) {
    return <AwardIcon className={className} aria-hidden="true" />;
  }
  return <BellIcon className={className} aria-hidden="true" />;
}

/** Định dạng dùng cho câu thông báo, theo ngôn ngữ đang xem */
export function useNotificationText() {
  const t = useTranslations("Notifications.messages");
  const format = useFormatter();
  const formatters: NotificationFormatters = {
    stay: (checkIn, checkOut) => formatStayRange(format, checkIn, checkOut),
    instant: (iso) => format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" }),
    money: (amount, currency) => format.number(amount, { style: "currency", currency }),
  };
  return (notification: NotificationDto) => {
    const { key, values } = notificationMessage(notification, formatters);
    return t(key, values);
  };
}

interface NotificationItemProps {
  notification: NotificationDto;
  /** Bấm vào: đánh dấu đã đọc (nơi gọi cập nhật danh sách) rồi đi tới trang liên quan */
  onOpen: (notification: NotificationDto) => void;
  compact?: boolean;
}

export function NotificationItem({ notification, onOpen, compact = false }: NotificationItemProps) {
  const tList = useTranslations("Notifications");
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const text = useNotificationText();
  const unread = notification.readAt === null;

  return (
    <Link
      href={notificationPath(notification)}
      onClick={() => onOpen(notification)}
      className={cn(
        "flex items-start gap-3 rounded-lg p-3 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
        unread && "bg-accent/40",
        compact && "p-2",
      )}
    >
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-muted">
        <NotificationIcon type={notification.type} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className={cn("text-sm", compact && "line-clamp-3")}>{text(notification)}</span>
        <span className="text-xs text-muted-foreground">
          <time dateTime={notification.createdAt}>
            {format.relativeTime(new Date(notification.createdAt), now)}
          </time>
        </span>
      </span>
      {unread && (
        <span className="mt-2 size-2 shrink-0 rounded-full bg-primary">
          <span className="sr-only">{tList("unread")}</span>
        </span>
      )}
    </Link>
  );
}
