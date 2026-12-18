import { Controller, Get } from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import type { AdminOverview } from '@beeana/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { AdminPolicy } from './admin.policy.js';

@Can(AdminPolicy, 'viewDashboard')
@Controller('admin/overview')
export class AdminOverviewController {
  constructor(private readonly prisma: PrismaService) {}

  /** Số liệu cho trang tổng quan: việc đang chờ admin xử lý */
  @Get()
  async overview(): Promise<AdminOverview> {
    const [users, pendingListings, publishedListings, pendingIdentityVerifications] =
      await Promise.all([
        this.prisma.user.count(),
        this.prisma.listing.count({ where: { status: 'PENDING_REVIEW' } }),
        this.prisma.listing.count({ where: { status: 'PUBLISHED' } }),
        this.prisma.identityVerification.count({ where: { status: 'PENDING' } }),
      ]);
    return { users, pendingListings, publishedListings, pendingIdentityVerifications };
  }
}
