import { Policy } from '@nestjs/authorization';
import type { AuthUser } from '../auth/auth-user.js';

/** Quyền của khu vực quản trị. Khách (null) và user thường đều bị từ chối. */
@Policy()
export class AdminPolicy {
  manageUsers(user: AuthUser | null) {
    return user?.role === 'ADMIN';
  }
}
