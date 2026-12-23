import { Body, Controller, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { Throttle, hours } from '@nestjs/throttler';
import { createReportSchema, type CreateReportInput, type CreatedReport } from '@beeana/shared';
import type { AuthUser } from '../auth/auth-user.js';
import { ReportsService } from './reports.service.js';

@Can.Anyone()
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  /** Gửi báo cáo vi phạm (C7); giới hạn số lần để không bị dùng để quấy rối */
  @Post()
  @Throttle({ default: { limit: 10, ttl: hours(1) } })
  create(
    @CurrentUser() user: AuthUser,
    @Body({ schema: createReportSchema }) body: CreateReportInput,
  ): Promise<CreatedReport> {
    return this.reports.create(user.id, body);
  }
}
