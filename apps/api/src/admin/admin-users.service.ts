import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { SessionService } from '@nestjs/authentication';
import {
  ErrorCode,
  type AdminAuditEntry,
  type AdminUserDetail,
  type AdminUserListItem,
  type AdminUsersQuery,
  type AuditAction,
  type Paginated,
  type UserRole,
} from '@beeana/shared';
import { AppException } from '../common/errors/app.exception.js';
import type { Prisma, User } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { UsersService } from '../users/users.service.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Quản lý user cho admin (A2). Mọi thao tác thay đổi đều ghi AuditLog. */
@Injectable()
export class AdminUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessionService: SessionService,
    private readonly usersService: UsersService,
    private readonly realtime: RealtimeService,
  ) {}

  /** Mới đăng ký trước. id là UUID v7 (tăng theo thời gian) nên dùng luôn làm cursor. */
  async list(query: AdminUsersQuery): Promise<Paginated<AdminUserListItem>> {
    if (query.cursor && !UUID.test(query.cursor)) {
      throw new AppException(ErrorCode.BAD_REQUEST, 'Invalid cursor');
    }
    const where: Prisma.UserWhereInput = {
      role: query.role,
      status: query.status,
      ...(query.q && {
        OR: [
          { email: { contains: query.q, mode: 'insensitive' } },
          { firstName: { contains: query.q, mode: 'insensitive' } },
          { lastName: { contains: query.q, mode: 'insensitive' } },
        ],
      }),
    };
    const rows = await this.prisma.user.findMany({
      where,
      orderBy: { id: 'desc' },
      take: query.limit + 1,
      ...(query.cursor && { cursor: { id: query.cursor }, skip: 1 }),
    });
    const items = rows.slice(0, query.limit);
    return {
      items: items.map((user) => this.toListItem(user)),
      nextCursor: rows.length > query.limit ? items.at(-1)!.id : null,
    };
  }

  async detail(id: string): Promise<AdminUserDetail> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { authAccounts: { select: { provider: true } } },
    });
    if (!user) {
      throw new NotFoundException();
    }
    const [sessions, logs] = await Promise.all([
      this.sessionService.list(id),
      this.prisma.auditLog.findMany({
        where: { entityType: 'User', entityId: id },
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: { actor: { select: { id: true, firstName: true, lastName: true } } },
      }),
    ]);
    return {
      ...this.toListItem(user),
      bio: user.bio,
      identityVerified: user.identityVerifiedAt !== null,
      isSuperhost: user.isSuperhost,
      hasPassword: user.passwordHash !== null,
      googleLinked: user.authAccounts.some((account) => account.provider === 'GOOGLE'),
      activeSessions: sessions.length,
      history: logs.map(
        (log): AdminAuditEntry => ({
          id: log.id,
          action: log.action,
          actor: log.actor,
          metadata: log.metadata as Record<string, unknown> | null,
          createdAt: log.createdAt.toISOString(),
        }),
      ),
    };
  }

  /** Khóa tài khoản và đăng xuất user khỏi mọi thiết bị ngay lập tức. */
  async suspend(adminId: string, id: string, reason: string) {
    this.ensureNotSelf(adminId, id);
    await this.changeUser(adminId, id, { status: 'SUSPENDED' }, 'user.suspended', { reason });
    // Phiên cũng tự hết hiệu lực ở request kế tiếp (SessionAuth đọc trạng thái mới nhất),
    // xóa hẳn để danh sách phiên sạch sẽ.
    await this.sessionService.revokeAll(id);
    // revokeAll không phát sự kiện đăng xuất nên ngắt kết nối realtime ở đây
    this.realtime.disconnectUser(id);
    return this.detail(id);
  }

  async unsuspend(adminId: string, id: string) {
    await this.changeUser(adminId, id, { status: 'ACTIVE' }, 'user.unsuspended');
    return this.detail(id);
  }

  async setRole(adminId: string, id: string, role: UserRole) {
    this.ensureNotSelf(adminId, id);
    await this.changeUser(
      adminId,
      id,
      { role },
      role === 'ADMIN' ? 'user.admin_granted' : 'user.admin_revoked',
    );
    return this.detail(id);
  }

  /** Cập nhật user và ghi AuditLog trong cùng một transaction. */
  private async changeUser(
    adminId: string,
    id: string,
    data: Prisma.UserUpdateInput,
    action: AuditAction,
    metadata?: Record<string, string>,
  ) {
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.user.updateMany({ where: { id }, data });
      if (count === 0) {
        throw new NotFoundException();
      }
      await tx.auditLog.create({
        data: { actorId: adminId, action, entityType: 'User', entityId: id, metadata },
      });
    });
  }

  private ensureNotSelf(adminId: string, id: string) {
    if (adminId === id) {
      throw new AppException(
        ErrorCode.CANNOT_MODIFY_SELF,
        'Admins cannot suspend themselves or revoke their own admin role',
        HttpStatus.FORBIDDEN,
      );
    }
  }

  private toListItem(user: User): AdminUserListItem {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      avatarUrl: this.usersService.avatarUrl(user.avatarKey),
      role: user.role,
      status: user.status,
      emailVerified: user.emailVerifiedAt !== null,
      createdAt: user.createdAt.toISOString(),
      lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
    };
  }
}
