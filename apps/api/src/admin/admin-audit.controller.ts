import { Controller, Get, Query } from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import { auditLogQuerySchema, type AuditLogItem, type AuditLogQuery, type Paginated } from '@beeana/shared';
import { AdminPolicy } from './admin.policy.js';
import { AdminAuditService } from './admin-audit.service.js';

@Can(AdminPolicy, 'viewAuditLog')
@Controller('admin/audit-logs')
export class AdminAuditController {
  constructor(private readonly audit: AdminAuditService) {}

  @Get()
  list(@Query({ schema: auditLogQuerySchema }) query: AuditLogQuery): Promise<Paginated<AuditLogItem>> {
    return this.audit.list(query);
  }
}
