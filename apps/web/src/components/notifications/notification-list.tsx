"use client";

import type { NotificationDto, Paginated } from "@beeana/shared";
import { BellIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api/client";
import { useErrorMessage } from "@/lib/forms/messages";
import { NotificationItem, markNotificationRead, notifyNotificationsChanged } from "./notification-item";

/** Trang thông báo: trang đầu dựng sẵn ở server, "Xem thêm" tải tiếp theo cursor */
export function NotificationList({ initial }: { initial: Paginated<NotificationDto> }) {
  const t = useTranslations("Notifications");
  const errorMessage = useErrorMessage();
  const [items, setItems] = useState(initial.items);
  const [cursor, setCursor] = useState(initial.nextCursor);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function loadMore() {
    if (!cursor) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const page = await apiFetch<Paginated<NotificationDto>>(
        `/notifications?cursor=${encodeURIComponent(cursor)}`,
      );
      setItems((current) => [...current, ...page.items]);
      setCursor(page.nextCursor);
    } catch (cause) {
      setError(cause);
    } finally {
      setLoading(false);
    }
  }

  async function markAllRead() {
    const now = new Date().toISOString();
    setItems((current) => current.map((item) => ({ ...item, readAt: item.readAt ?? now })));
    await apiFetch("/notifications/read-all", { method: "POST" }).catch(() => undefined);
    notifyNotificationsChanged();
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-16 text-center">
        <BellIcon className="size-10 text-muted-foreground" aria-hidden="true" />
        <p className="text-muted-foreground">{t("empty")}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button
          variant="outline"
          onClick={markAllRead}
          disabled={items.every((item) => item.readAt !== null)}
        >
          {t("markAllRead")}
        </Button>
      </div>
      <ul className="flex flex-col gap-1">
        {items.map((item) => (
          <li key={item.id}>
            <NotificationItem notification={item} onOpen={markNotificationRead} />
          </li>
        ))}
      </ul>
      {error !== null && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(error)}
        </p>
      )}
      {cursor && (
        <Button variant="outline" className="self-center" onClick={loadMore} disabled={loading}>
          {t("loadMore")}
        </Button>
      )}
    </div>
  );
}
