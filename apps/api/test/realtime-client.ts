import type { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { REALTIME_PATH, type RealtimeEvent, type ServerToClientEvents } from '@beeana/shared';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import type { Env } from '../src/config/env.js';

export type TestSocket = Socket<ServerToClientEvents>;

/**
 * Mở cổng cho app test (mặc định e2e chỉ init, không listen) và trả về hàm tạo socket.
 * Socket gửi cookie phiên và Origin như trình duyệt mở trang web.
 */
export async function listenForSockets(app: NestExpressApplication) {
  await app.listen(0, '127.0.0.1');
  const { port } = app.getHttpServer().address() as AddressInfo;
  const webOrigin = app.get<ConfigService<Env, true>>(ConfigService).get('WEB_ORIGIN', { infer: true });
  const sockets: TestSocket[] = [];

  function connect(options: { cookie?: string; origin?: string } = {}): TestSocket {
    const socket: TestSocket = io(`http://127.0.0.1:${port}`, {
      path: REALTIME_PATH,
      addTrailingSlash: false,
      transports: ['websocket'],
      reconnection: false,
      forceNew: true,
      extraHeaders: {
        Origin: options.origin ?? webOrigin.replace(/\/$/, ''),
        ...(options.cookie && { Cookie: options.cookie }),
      },
    });
    sockets.push(socket);
    return socket;
  }

  return {
    connect,
    /** Đóng mọi socket đã mở (gọi trước app.close()) */
    closeAll: () => sockets.forEach((socket) => socket.disconnect()),
  };
}

/** Chờ socket kết nối xong; server từ chối thì báo lỗi kèm message của server */
export function connected(socket: TestSocket): Promise<void> {
  return new Promise((resolve, reject) => {
    socket.once('connect', () => resolve());
    socket.once('connect_error', (error) => reject(error));
  });
}

/** Lỗi khi server từ chối bắt tay */
export function rejected(socket: TestSocket): Promise<Error> {
  return new Promise((resolve, reject) => {
    socket.once('connect', () => reject(new Error('Socket connected but should have been rejected')));
    socket.once('connect_error', (error) => resolve(error));
  });
}

/** Lý do socket bị ngắt */
export function disconnected(socket: TestSocket): Promise<string> {
  return new Promise((resolve) => socket.once('disconnect', (reason) => resolve(reason)));
}

/** Lần tới server đẩy sự kiện `event` (hết hạn thì báo lỗi) */
export function nextEvent<E extends RealtimeEvent>(
  socket: TestSocket,
  event: E,
  timeoutMs = 3000,
): Promise<Parameters<ServerToClientEvents[E]>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`No "${event}" event within ${timeoutMs} ms`)),
      timeoutMs,
    );
    const listener = (...args: unknown[]) => {
      clearTimeout(timer);
      resolve(args as Parameters<ServerToClientEvents[E]>);
    };
    (socket as Socket).once(event as string, listener);
  });
}

/** Ghi lại mọi sự kiện `event` nhận được, để kiểm tra một sự kiện KHÔNG tới */
export function collect<E extends RealtimeEvent>(socket: TestSocket, event: E) {
  const received: Parameters<ServerToClientEvents[E]>[] = [];
  (socket as Socket).on(event as string, (...args: unknown[]) => {
    received.push(args as Parameters<ServerToClientEvents[E]>);
  });
  return received;
}
