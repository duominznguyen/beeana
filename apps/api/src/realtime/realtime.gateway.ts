import { Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { AuthenticationEvents, WsAuthenticator } from '@nestjs/authentication';
import {
  WebSocketGateway,
  WebSocketServer,
  type OnGatewayConnection,
  type OnGatewayInit,
} from '@nestjs/websockets';
import { REALTIME_PATH, type ServerToClientEvents } from '@beeana/shared';
import type { Subscription } from 'rxjs';
import type { Server, Socket } from 'socket.io';
import type { AuthUser } from '../auth/auth-user.js';
import { sessionRoom, userRoom } from './realtime-rooms.js';

/** Socket chỉ nhận sự kiện từ server, không có sự kiện nào từ client */
type NoEvents = Record<string, never>;

interface SocketData {
  userId: string;
  /** Id phiên đăng nhập (SHA-256 của token trong cookie), trùng với id trong sự kiện sign-out */
  sessionId: string | null;
}

export type RealtimeServer = Server<NoEvents, ServerToClientEvents, NoEvents, SocketData>;
type RealtimeSocket = Socket<NoEvents, ServerToClientEvents, NoEvents, SocketData>;

/**
 * Kết nối realtime của trình duyệt (socket.io qua `/api/socket.io`).
 *
 * Bắt tay được xác thực bằng chính cookie phiên như request HTTP (`WsAuthenticator`), trong
 * middleware của socket.io nên kết nối không hợp lệ bị từ chối trước khi client nhận `connect`.
 * Trang ở origin lạ không gửi được cookie hợp lệ (trustedOrigins), nên cũng bị từ chối.
 *
 * Gateway không có handler nào cho sự kiện từ client: mọi thao tác ghi đi qua REST. Server chỉ
 * đẩy sự kiện tới room của người dùng, qua RealtimeService.
 */
@WebSocketGateway({ path: REALTIME_PATH, addTrailingSlash: false, serveClient: false })
export class RealtimeGateway implements OnGatewayInit, OnGatewayConnection, OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RealtimeGateway.name);
  private subscription?: Subscription;

  @WebSocketServer()
  server?: RealtimeServer;

  constructor(
    private readonly wsAuthenticator: WsAuthenticator,
    private readonly events: AuthenticationEvents,
  ) {}

  afterInit(server: RealtimeServer) {
    server.use((socket, next) => {
      void this.authenticate(socket).then(next);
    });
  }

  handleConnection(socket: RealtimeSocket) {
    const { userId, sessionId } = socket.data;
    void socket.join(sessionId ? [userRoom(userId), sessionRoom(sessionId)] : [userRoom(userId)]);
  }

  /** Phiên bị thu hồi ở nơi khác (đăng xuất, đăng xuất mọi thiết bị, đặt lại mật khẩu): ngắt socket ngay */
  onModuleInit() {
    this.subscription = this.events.events$.subscribe((event) => {
      if (event.type === 'sign-out') {
        if (event.everywhere) {
          this.disconnect(userRoom(event.userId));
        } else if (event.sessionId) {
          this.disconnect(sessionRoom(event.sessionId));
        }
      } else if (event.type === 'password-reset') {
        this.disconnect(userRoom(event.userId));
      }
    });
  }

  onModuleDestroy() {
    this.subscription?.unsubscribe();
  }

  /** Ngắt mọi socket trong room; client không tự kết nối lại sau khi bị server ngắt */
  disconnect(room: string) {
    this.server?.in(room).disconnectSockets(true);
  }

  private async authenticate(socket: RealtimeSocket): Promise<Error | undefined> {
    const auth = await this.wsAuthenticator.authenticateConnection(socket, undefined, { required: false });
    if (!auth) {
      return new Error('UNAUTHORIZED');
    }
    const user = auth.user as AuthUser;
    const session = auth.session as { id?: unknown } | undefined;
    socket.data = { userId: user.id, sessionId: typeof session?.id === 'string' ? session.id : null };
    this.logger.debug(`Socket ${socket.id} connected for user ${user.id}`);
    return undefined;
  }
}
