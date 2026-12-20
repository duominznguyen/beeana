import type { UnreadConversationCount } from "@beeana/shared";
import { useSyncExternalStore } from "react";
import { ApiError, apiFetch } from "@/lib/api/client";
import { getRealtimeSocket, type RealtimeSocket } from "@/lib/realtime/socket";

/*
 * Số hội thoại có tin chưa đọc (khách và host), dùng chung cho mọi badge trong tab:
 * một request cho cả trang, làm mới khi có tin mới hoặc vừa đọc (kể cả ở tab khác), khi kết nối
 * lại và khi quay lại tab.
 */

const EMPTY: UnreadConversationCount = { guest: 0, host: 0 };

let snapshot = EMPTY;
const listeners = new Set<() => void>();
let loading = false;
let stale = false;
let teardown: (() => void) | null = null;

function emit(next: UnreadConversationCount) {
  if (next.guest === snapshot.guest && next.host === snapshot.host) {
    return;
  }
  snapshot = next;
  for (const listener of listeners) {
    listener();
  }
}

/** Tải lại số chưa đọc; đang tải thì tải thêm một lần sau khi xong để không bỏ sót thay đổi */
export function refreshUnreadConversations() {
  if (loading) {
    stale = true;
    return;
  }
  loading = true;
  apiFetch<UnreadConversationCount>("/conversations/unread-count")
    .then(emit)
    .catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 401) {
        emit(EMPTY);
      }
    })
    .finally(() => {
      loading = false;
      if (stale) {
        stale = false;
        refreshUnreadConversations();
      }
    });
}

function start(): () => void {
  let socket: RealtimeSocket | undefined;
  let stopped = false;
  const refresh = () => refreshUnreadConversations();
  refreshUnreadConversations();
  window.addEventListener("focus", refresh);
  void getRealtimeSocket().then((connected) => {
    if (stopped) {
      return;
    }
    socket = connected;
    socket.on("message.created", refresh);
    socket.on("conversation.read", refresh);
    socket.io.on("reconnect", refresh);
  });
  return () => {
    stopped = true;
    window.removeEventListener("focus", refresh);
    socket?.off("message.created", refresh);
    socket?.off("conversation.read", refresh);
    socket?.io.off("reconnect", refresh);
  };
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  teardown ??= start();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      teardown?.();
      teardown = null;
    }
  };
}

/** Số hội thoại chưa đọc; trên server và trước khi tải xong là 0 */
export function useUnreadConversations(): UnreadConversationCount {
  return useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => EMPTY,
  );
}
