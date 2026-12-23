import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ReviewsService } from './reviews.service.js';

/** Việc định kỳ của đánh giá: công bố khi hết hạn, nhắc lần cuối */
@Injectable()
export class ReviewsJobs {
  private readonly logger = new Logger(ReviewsJobs.name);

  constructor(private readonly reviews: ReviewsService) {}

  @Cron(CronExpression.EVERY_HOUR, { name: 'reviews.maintain', waitForCompletion: true })
  async run(): Promise<void> {
    try {
      const now = new Date();
      const published = await this.reviews.publishDue(now);
      const reminded = await this.reviews.sendFinalReminders(now);
      if (published > 0 || reminded > 0) {
        this.logger.log(`Published reviews of ${published} stays, sent final reminders for ${reminded}`);
      }
    } catch (error) {
      this.logger.error('Failed to maintain reviews', error);
    }
  }
}
