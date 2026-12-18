import type { User } from '../generated/prisma/client.js';
import type { UserRole } from '@beeana/shared';

/**
 * User của mỗi request đã đăng nhập (`@CurrentUser()`), đọc mới từ database ở mọi request,
 * cùng câu truy vấn với phiên đăng nhập. Không chứa hash mật khẩu.
 */
export interface AuthUser {
  id: string;
  email: string;
  /** `@Authenticate({ verifiedEmail: true })` đọc trường này */
  emailVerified: boolean;
  firstName: string;
  lastName: string;
  role: UserRole;
}

/** null với user bị khóa: phiên của họ kết thúc ngay ở request tiếp theo. */
export function toAuthUser(user: User): AuthUser | null {
  if (user.status !== 'ACTIVE') {
    return null;
  }
  return {
    id: user.id,
    email: user.email,
    emailVerified: user.emailVerifiedAt !== null,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
  };
}

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: AuthUser;
    sessionExtra: { user: AuthUser | null };
  }
}
