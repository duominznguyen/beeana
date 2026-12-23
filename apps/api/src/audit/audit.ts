import type { AuditAction, AuditEntityType } from '@beeana/shared';
import type { Prisma } from '../generated/prisma/client.js';

/** Client Prisma hoặc transaction: chỉ cần bảng AuditLog */
type AuditDb = Pick<Prisma.TransactionClient, 'auditLog'>;

export interface AuditEntry {
  /** null nếu do hệ thống thực hiện (cron, script) */
  actorId: string | null;
  action: AuditAction;
  entityType: AuditEntityType;
  entityId: string;
  metadata?: Prisma.InputJsonValue;
  ipAddress?: string | null;
}

/** Ghi một dòng nhật ký. Hành động phải có trong AUDIT_ACTIONS để trang Nhật ký của admin có nhãn. */
export function writeAudit(db: AuditDb, entry: AuditEntry) {
  return db.auditLog.create({ data: entry });
}

/** Ghi cùng một hành động cho nhiều đối tượng */
export function writeAudits(db: AuditDb, entries: AuditEntry[]) {
  return db.auditLog.createMany({ data: entries });
}
