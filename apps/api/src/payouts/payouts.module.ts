import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { PayoutMethodsService } from './payout-methods.service.js';
import { PayoutsController } from './payouts.controller.js';
import { PayoutsJobs } from './payouts.jobs.js';
import { PayoutsService } from './payouts.service.js';

/** Thu nhập và payout giả lập của host (H7) */
@Module({
  imports: [NotificationsModule],
  controllers: [PayoutsController],
  providers: [PayoutsService, PayoutMethodsService, PayoutsJobs],
  exports: [PayoutsService],
})
export class PayoutsModule {}
