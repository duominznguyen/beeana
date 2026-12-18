import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  SessionCookieProvider,
  type SessionRecord,
} from '@nestjs/authentication';
import type { AuthUser } from './auth-user.js';

/**
 * Xác thực request bằng cookie phiên đăng nhập. Chạy ở mọi request có cookie:
 * user bị khóa (null) thì phiên kết thúc ngay, không đợi phiên hết hạn.
 */
@Injectable()
export class SessionAuth extends SessionCookieProvider<AuthUser> {
  constructor(registry: AuthenticationRegistry) {
    super();
    registry.registerProvider(this);
  }

  // PrismaAuthenticationStore.getSession() đã đọc user cùng câu truy vấn
  validate(session: SessionRecord) {
    return session.extra?.user ?? null;
  }
}
