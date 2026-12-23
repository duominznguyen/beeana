import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import {
  adminReportsQuerySchema,
  reportActionSchema,
  type AdminReportDetail,
  type AdminReportListItem,
  type AdminReportsQuery,
  type Paginated,
  type ReportActionInput,
} from '@beeana/shared';
import type { AuthUser } from '../auth/auth-user.js';
import { AdminPolicy } from './admin.policy.js';
import { AdminReportsService } from './admin-reports.service.js';

const uuid = new ParseUUIDPipe();

/** Hàng đợi báo cáo vi phạm (A7) và hiện lại nội dung đã ẩn */
@Can(AdminPolicy, 'manageReports')
@Controller('admin')
export class AdminReportsController {
  constructor(private readonly reports: AdminReportsService) {}

  @Get('reports')
  list(
    @Query({ schema: adminReportsQuerySchema }) query: AdminReportsQuery,
  ): Promise<Paginated<AdminReportListItem>> {
    return this.reports.list(query);
  }

  @Get('reports/:id')
  detail(@Param('id', uuid) id: string): Promise<AdminReportDetail> {
    return this.reports.detail(id);
  }

  @Post('reports/:id/dismiss')
  @HttpCode(200)
  dismiss(@CurrentUser() admin: AuthUser, @Param('id', uuid) id: string): Promise<AdminReportDetail> {
    return this.reports.dismiss(admin.id, id);
  }

  @Post('reports/:id/hide-content')
  @HttpCode(200)
  hideContent(
    @CurrentUser() admin: AuthUser,
    @Param('id', uuid) id: string,
    @Body({ schema: reportActionSchema }) body: ReportActionInput,
  ): Promise<AdminReportDetail> {
    return this.reports.hideContent(admin.id, id, body.reason);
  }

  @Post('reports/:id/suspend-user')
  @HttpCode(200)
  suspendUser(
    @CurrentUser() admin: AuthUser,
    @Param('id', uuid) id: string,
    @Body({ schema: reportActionSchema }) body: ReportActionInput,
  ): Promise<AdminReportDetail> {
    return this.reports.suspendOwner(admin.id, id, body.reason);
  }

  @Post('reviews/:id/restore')
  @HttpCode(204)
  restoreReview(@CurrentUser() admin: AuthUser, @Param('id', uuid) id: string): Promise<void> {
    return this.reports.restoreReview(admin.id, id);
  }

  @Post('messages/:id/restore')
  @HttpCode(204)
  restoreMessage(@CurrentUser() admin: AuthUser, @Param('id', uuid) id: string): Promise<void> {
    return this.reports.restoreMessage(admin.id, id);
  }
}
