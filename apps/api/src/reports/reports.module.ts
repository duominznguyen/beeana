import { Module } from '@nestjs/common';
import { ReportsController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';

/** Báo cáo vi phạm của người dùng (C7). Hàng đợi xử lý của admin (A7) nằm trong AdminModule. */
@Module({
  controllers: [ReportsController],
  providers: [ReportsService],
})
export class ReportsModule {}
