import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PayoutsService } from './payouts.service.js';

/** Payout giả lập: lên lịch và chi các khoản tới hạn */
@Injectable()
export class PayoutsJobs {
  private readonly logger = new Logger(PayoutsJobs.name);

  constructor(private readonly payouts: PayoutsService) {}

  @Cron(CronExpression.EVERY_10_MINUTES, { name: 'payouts.process', waitForCompletion: true })
  async run(): Promise<void> {
    try {
      const { scheduled, paid } = await this.payouts.processDue(new Date());
      if (scheduled + paid > 0) {
        this.logger.log(`Scheduled ${scheduled} payouts, paid ${paid}`);
      }
    } catch (error) {
      this.logger.error('Failed to process payouts', error);
    }
  }
}
