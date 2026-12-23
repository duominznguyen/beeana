import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { SuperhostService } from './superhost.service.js';

/** Xét Superhost lúc 00:00 ngày đầu mỗi quý (giờ Việt Nam) */
@Injectable()
export class SuperhostJobs {
  private readonly logger = new Logger(SuperhostJobs.name);

  constructor(private readonly superhost: SuperhostService) {}

  @Cron('0 0 1 1,4,7,10 *', {
    name: 'superhost.evaluate',
    timeZone: 'Asia/Ho_Chi_Minh',
    waitForCompletion: true,
  })
  async run(): Promise<void> {
    try {
      await this.superhost.evaluate();
    } catch (error) {
      this.logger.error('Failed to evaluate superhosts', error);
    }
  }
}
