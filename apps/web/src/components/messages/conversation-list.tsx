"use client";

import type { ConversationListItem, ConversationRole, InboxFilter, Paginated } from "@beeana/shared";
import { MessageCircleIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api/client";
import { useErrorMessage } from "@/lib/forms/messages";
import { useRealtimeEvent, useRealtimeReconnect } from "@/lib/realtime/use-realtime-event";
import { useReshow } from "@/lib/use-reshow";
import { ConversationRow } from "./conversation-row";

interface ConversationListProps {
  /** Trang đầu, dựng sẵn ở server */
  initial: Paginated<ConversationListItem>;
  role: ConversationRole;
  filter: InboxFilter;
  listingId?: string;
  emptyText: string;
  /** Thêm vào ô trống, vd link tìm chỗ ở */
  emptyAction?: ReactNode;
}

/** Ghép trang mới vào danh sách đang có, không trùng hội thoại */
function appendNew(current: ConversationListItem[], incoming: ConversationListItem[]) {
  const known = new Set(current.map((item) => item.id));
  return [...current, ...incoming.filter((item) => !known.has(item.id))];
}

/**
 * Hộp thư: hội thoại có tin mới nhất lên đầu. Tin mới tới qua realtime thì đưa hội thoại lên đầu ngay;
 * hội thoại chưa có trong danh sách, tin hệ thống (giai đoạn có thể đổi) hay đang lọc thì tải lại trang đầu.
 */
export function ConversationList({
  initial,
  role,
  filter,
  listingId,
  emptyText,
  emptyAction,
}: ConversationListProps) {
  const t = useTranslations("Messages");
  const errorMessage = useErrorMessage();
  const [items, setItems] = useState(initial.items);
  const [cursor, setCursor] = useState(initial.nextCursor);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  function path(cursorParam?: string) {
    const query = new URLSearchParams({ role, filter, ...(listingId && { listingId }) });
    if (cursorParam) {
      query.set("cursor", cursorParam);
    }
    return `/conversations?${query}`;
  }

  async function refreshFirstPage() {
    try {
      const page = await apiFetch<Paginated<ConversationListItem>>(path());
      // Giữ các trang đã tải thêm; trang đầu mới thay phần đầu danh sách
      setItems((current) => appendNew(page.items, current));
      setCursor((current) => current ?? page.nextCursor);
    } catch {
      // Lần sau (tin mới, kết nối lại) sẽ thử lại
    }
  }

  async function loadMore() {
    if (!cursor) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const page = await apiFetch<Paginated<ConversationListItem>>(path(cursor));
      setItems((current) => appendNew(current, page.items));
      setCursor(page.nextCursor);
    } catch (cause) {
      setError(cause);
    } finally {
      setLoading(false);
    }
  }

  useRealtimeEvent("message.created", ({ conversationId, role: eventRole, message }) => {
    if (eventRole !== role) {
      return;
    }
    const known = items.some((item) => item.id === conversationId);
    if (!known || message.type === "SYSTEM" || filter !== "all") {
      void refreshFirstPage();
      return;
    }
    setItems((current) => {
      const item = current.find((entry) => entry.id === conversationId);
      if (!item) {
        return current;
      }
      // Tin của chính mình (từ tab khác) thì hội thoại coi như đã đọc
      const updated = { ...item, lastMessage: message, unread: message.sender !== role };
      return [updated, ...current.filter((entry) => entry.id !== conversationId)];
    });
  });

  // Mình vừa đọc hội thoại (ở trang hội thoại, tab khác): bỏ dấu chưa đọc, giữ nguyên vị trí
  useRealtimeEvent("conversation.read", ({ conversationId, reader }) => {
    if (reader === role) {
      setItems((current) =>
        current.map((item) => (item.id === conversationId ? { ...item, unread: false } : item)),
      );
    }
  });

  useRealtimeReconnect(() => void refreshFirstPage());
  useReshow(() => void refreshFirstPage());

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-16 text-center">
        <MessageCircleIcon className="size-10 text-muted-foreground" aria-hidden="true" />
        <p className="text-muted-foreground">{emptyText}</p>
        {emptyAction}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-3">
        {items.map((item) => (
          <li key={item.id}>
            <ConversationRow conversation={item} />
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
