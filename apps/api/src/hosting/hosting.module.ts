import { Module } from '@nestjs/common';
import { BookingsModule } from '../bookings/bookings.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { PayoutsModule } from '../payouts/payouts.module.js';
import { ReviewsModule } from '../reviews/reviews.module.js';
import { HostTodayService } from './host-today.service.js';
import { HostingController } from './hosting.controller.js';
import { SuperhostJobs } from './superhost.jobs.js';
import { SuperhostService } from './superhost.service.js';

/** Trang Hôm nay (H6) và Superhost (H8). Tỷ lệ phản hồi (host-response-stats.ts) là hàm thuần dùng chung. */
@Module({
  imports: [BookingsModule, ReviewsModule, PayoutsModule, NotificationsModule],
  controllers: [HostingController],
  providers: [HostTodayService, SuperhostService, SuperhostJobs],
  exports: [SuperhostService],
})
export class HostingModule {}
