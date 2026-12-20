import { REALTIME_PATH, type ServerToClientEvents } from "@beeana/shared";
import type { Socket } from "socket.io-client";
import { BROWSER_API_BASE } from "@/lib/api/client";

export type RealtimeSocket = Socket<ServerToClientEvents>;

let connection: Promise<RealtimeSocket> | null = null;

/**
 * Kết nối realtime dùng chung cho cả tab (chỉ gọi ở trình duyệt). Tạo lúc component đầu tiên cần,
 * tải socket.io-client lúc đó nên không nằm trong JS tải lần đầu.
 *
 * Đi qua `/api` của web như mọi request API: cookie phiên là cookie của trang, không cần CORS.
 * Server từ chối (chưa đăng nhập) hoặc ngắt (đăng xuất, phiên bị thu hồi) thì không tự kết nối lại;
 * mất mạng, API khởi động lại thì socket.io tự kết nối lại.
 */
export function getRealtimeSocket(): Promise<RealtimeSocket> {
  connection ??= import("socket.io-client").then(({ io }) =>
    io({
      path: `${BROWSER_API_BASE}${REALTIME_PATH}`,
      addTrailingSlash: false,
      // WebSocket trước; proxy không chuyển được WebSocket thì dùng long-polling
      transports: ["websocket", "polling"],
      tryAllTransports: true,
    }),
  );
  return connection;
}
