import { Controller, Get, Query } from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import { adminDashboardQuerySchema, type AdminDashboard, type AdminDashboardQuery } from '@beeana/shared';
import { AdminPolicy } from './admin.policy.js';
import { AdminDashboardService } from './admin-dashboard.service.js';

@Can(AdminPolicy, 'viewDashboard')
@Controller('admin/dashboard')
export class AdminDashboardController {
  constructor(private readonly dashboard: AdminDashboardService) {}

  /** Số liệu tổng quan, việc đang chờ admin và doanh thu phí theo tháng của năm `year` (mặc định năm nay) */
  @Get()
  get(@Query({ schema: adminDashboardQuerySchema }) query: AdminDashboardQuery): Promise<AdminDashboard> {
    return this.dashboard.dashboard(query.year);
  }
}
