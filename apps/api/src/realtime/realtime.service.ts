import { Injectable } from '@nestjs/common';
import type { RealtimeEvent, ServerToClientEvents } from '@beeana/shared';
import { RealtimeGateway } from './realtime.gateway.js';
import { sessionRoom, userRoom } from './realtime-rooms.js';

/**
 * Đẩy sự kiện realtime tới người dùng. Chỉ gọi sau khi transaction đã commit: người nhận sẽ tải
 * dữ liệu qua REST, nên sự kiện không được tới trước dữ liệu.
 *
 * Khi socket server chưa chạy (script, test không mở cổng) thì không làm gì.
 */
@Injectable()
export class RealtimeService {
  constructor(private readonly gateway: RealtimeGateway) {}

  toUsers<E extends RealtimeEvent>(
    userIds: readonly string[],
    event: E,
    ...args: Parameters<ServerToClientEvents[E]>
  ): void {
    const server = this.gateway.server;
    if (!server || userIds.length === 0) {
      return;
    }
    server.to([...new Set(userIds)].map(userRoom)).emit(event, ...args);
  }

  /** Ngắt mọi kết nối của một người dùng (vd bị khóa tài khoản) */
  disconnectUser(userId: string): void {
    this.gateway.disconnect(userRoom(userId));
  }

  disconnectSession(sessionId: string): void {
    this.gateway.disconnect(sessionRoom(sessionId));
  }
}
