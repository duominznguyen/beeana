"use client";

import type { NotificationDto, Paginated, UnreadNotificationCount } from "@beeana/shared";
import { BellIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { apiFetch } from "@/lib/api/client";
import { useRealtimeEvent, useRealtimeReconnect } from "@/lib/realtime/use-realtime-event";
import {
  NOTIFICATIONS_CHANGED_EVENT,
  NotificationItem,
  markNotificationRead,
  notifyNotificationsChanged,
} from "./notification-item";

/** Số chưa đọc cập nhật qua WebSocket; vẫn hỏi lại thưa thớt phòng khi kết nối realtime không có */
const POLL_MS = 5 * 60_000;
const POPOVER_LIMIT = 10;

/** Chuông trên header: số thông báo chưa đọc và 10 thông báo mới nhất */
export function NotificationBell() {
  const t = useTranslations("Notifications");
  const tHeader = useTranslations("Header");
  const [count, setCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationDto[] | null>(null);
  const [failed, setFailed] = useState(false);

  const refreshCount = useCallback(() => {
    apiFetch<UnreadNotificationCount>("/notifications/unread-count")
      .then((result) => setCount(result.count))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    refreshCount();
    const timer = window.setInterval(refreshCount, POLL_MS);
    window.addEventListener("focus", refreshCount);
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, refreshCount);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshCount);
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, refreshCount);
    };
  }, [refreshCount]);

  function load() {
    setFailed(false);
    apiFetch<Paginated<NotificationDto>>(`/notifications?limit=${POPOVER_LIMIT}`)
      .then((page) => setItems(page.items))
      .catch(() => setFailed(true));
  }

  // Có thông báo mới (hoặc vừa đọc ở tab khác): cập nhật số, và danh sách nếu đang mở
  useRealtimeEvent("notifications.changed", () => {
    refreshCount();
    if (open) {
      load();
    }
  });
  useRealtimeReconnect(refreshCount);

  function changeOpen(next: boolean) {
    setOpen(next);
    if (next) {
      load();
      refreshCount();
    }
  }

  function openItem(notification: NotificationDto) {
    markNotificationRead(notification);
    setOpen(false);
  }

  async function markAllRead() {
    const now = new Date().toISOString();
    setItems((current) => current?.map((item) => ({ ...item, readAt: item.readAt ?? now })) ?? null);
    setCount(0);
    await apiFetch("/notifications/read-all", { method: "POST" }).catch(() => undefined);
    notifyNotificationsChanged();
  }

  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="icon-lg"
            className="relative rounded-full"
            aria-label={tHeader("unreadNotifications", { count })}
          />
        }
      >
        <BellIcon className="size-5" aria-hidden="true" />
        {count > 0 && (
          <span
            aria-hidden="true"
            className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[0.65rem] font-semibold text-white"
          >
            {count > 9 ? "9+" : count}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="w-[min(24rem,calc(100vw-1rem))] gap-1 p-2">
        <div className="flex items-center justify-between gap-2 px-2 py-1">
          <h2 className="font-semibold">{t("title")}</h2>
          <Button variant="link" size="sm" className="px-0" disabled={count === 0} onClick={markAllRead}>
            {t("markAllRead")}
          </Button>
        </div>
        <div className="flex max-h-[min(28rem,70vh)] flex-col gap-1 overflow-y-auto">
          {failed ? (
            <p role="alert" className="px-2 py-6 text-center text-sm text-destructive">
              {t("loadFailed")}
            </p>
          ) : items === null ? (
            <div className="flex flex-col gap-2 p-2" aria-hidden="true">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : items.length === 0 ? (
            <p className="px-2 py-6 text-center text-sm text-muted-foreground">{t("empty")}</p>
          ) : (
            items.map((item) => (
              <NotificationItem key={item.id} notification={item} onOpen={openItem} compact />
            ))
          )}
        </div>
        <Link
          href="/notifications"
          onClick={() => setOpen(false)}
          className={buttonVariants({ variant: "ghost", className: "w-full" })}
        >
          {t("viewAll")}
        </Link>
      </PopoverContent>
    </Popover>
  );
}
