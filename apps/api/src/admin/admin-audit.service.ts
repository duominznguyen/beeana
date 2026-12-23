import { Injectable } from '@nestjs/common';
import {
  ErrorCode,
  addDays,
  zonedInstant,
  type AuditLogItem,
  type AuditLogQuery,
  type Paginated,
} from '@beeana/shared';
import { AppException } from '../common/errors/app.exception.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VIETNAM_TIME_ZONE = 'Asia/Ho_Chi_Minh';

/** Nhật ký thao tác cho admin: mới nhất trước, lọc theo hành động, đối tượng, người làm, khoảng ngày */
@Injectable()
export class AdminAuditService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: AuditLogQuery): Promise<Paginated<AuditLogItem>> {
    if (query.cursor && !UUID.test(query.cursor)) {
      throw new AppException(ErrorCode.BAD_REQUEST, 'Invalid cursor');
    }
    const createdAt: Prisma.DateTimeFilter = {};
    if (query.from) {
      createdAt.gte = zonedInstant(query.from, '00:00', VIETNAM_TIME_ZONE);
    }
    if (query.to) {
      createdAt.lt = zonedInstant(addDays(query.to, 1), '00:00', VIETNAM_TIME_ZONE);
    }
    const rows = await this.prisma.auditLog.findMany({
      where: {
        ...(query.action && { action: query.action }),
        ...(query.entityType && { entityType: query.entityType }),
        ...(query.entityId && { entityId: query.entityId }),
        ...(query.actorId && { actorId: query.actorId }),
        ...((query.from || query.to) && { createdAt }),
      },
      // Id là UUID v7: thứ tự id cũng là thứ tự thời gian
      orderBy: { id: 'desc' },
      take: query.limit + 1,
      ...(query.cursor && { cursor: { id: query.cursor }, skip: 1 }),
      include: { actor: { select: { id: true, firstName: true, lastName: true, email: true } } },
    });
    const items = rows.slice(0, query.limit);
    return {
      items: items.map((row) => ({
        id: row.id,
        action: row.action,
        entityType: row.entityType,
        entityId: row.entityId,
        actor: row.actor,
        metadata: row.metadata as Record<string, unknown> | null,
        ipAddress: row.ipAddress,
        createdAt: row.createdAt.toISOString(),
      })),
      nextCursor: rows.length > query.limit ? items.at(-1)!.id : null,
    };
  }
}
