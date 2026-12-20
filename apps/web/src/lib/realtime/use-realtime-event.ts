"use client";

import type { RealtimeEvent, ServerToClientEvents } from "@beeana/shared";
import { useEffect, useEffectEvent, useState } from "react";
import type { Socket } from "socket.io-client";
import { getRealtimeSocket } from "./socket";

/** Socket không kèm kiểu sự kiện, để gắn/gỡ listener theo tên sự kiện truyền vào */
function untyped(socket: Awaited<ReturnType<typeof getRealtimeSocket>>): Socket {
  return socket as unknown as Socket;
}

/** Gọi `handler` mỗi khi server đẩy sự kiện `event` (handler luôn là bản mới nhất) */
export function useRealtimeEvent<E extends RealtimeEvent>(event: E, handler: ServerToClientEvents[E]) {
  const onEvent = useEffectEvent((...args: unknown[]) => {
    (handler as (...params: unknown[]) => void)(...args);
  });
  useEffect(() => {
    let cancelled = false;
    let socket: Socket | undefined;
    const listener = (...args: unknown[]) => onEvent(...args);
    void getRealtimeSocket().then((connected) => {
      if (!cancelled) {
        socket = untyped(connected);
        socket.on(event as string, listener);
      }
    });
    return () => {
      cancelled = true;
      socket?.off(event as string, listener);
    };
  }, [event]);
}

/**
 * Gọi `callback` mỗi lần kết nối lại sau khi bị mất: sự kiện trong lúc mất kết nối không tới,
 * nên nơi dùng tải lại dữ liệu qua REST.
 */
export function useRealtimeReconnect(callback: () => void) {
  const onReconnect = useEffectEvent(callback);
  useEffect(() => {
    let cancelled = false;
    let socket: Socket | undefined;
    const listener = () => onReconnect();
    void getRealtimeSocket().then((connected) => {
      if (!cancelled) {
        socket = untyped(connected);
        socket.io.on("reconnect", listener);
      }
    });
    return () => {
      cancelled = true;
      socket?.io.off("reconnect", listener);
    };
  }, []);
}

/** Socket đang kết nối hay không (false cả khi chưa kết nối xong lần đầu) */
export function useRealtimeConnected(): boolean {
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    let cancelled = false;
    let socket: Socket | undefined;
    const update = () => setConnected(socket?.connected ?? false);
    void getRealtimeSocket().then((created) => {
      if (!cancelled) {
        socket = untyped(created);
        update();
        socket.on("connect", update);
        socket.on("disconnect", update);
      }
    });
    return () => {
      cancelled = true;
      socket?.off("connect", update);
      socket?.off("disconnect", update);
    };
  }, []);
  return connected;
}
