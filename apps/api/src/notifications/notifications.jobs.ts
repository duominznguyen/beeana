import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { NotificationsService } from './notifications.service.js';

/** Việc định kỳ của thông báo: gửi email tin nhắn mới đã hẹn. Tắt bằng CRON_ENABLED=false. */
@Injectable()
export class NotificationsJobs {
  private readonly logger = new Logger(NotificationsJobs.name);

  constructor(private readonly notifications: NotificationsService) {}

  @Cron(CronExpression.EVERY_MINUTE, { name: 'notifications.deferred-email', waitForCompletion: true })
  async runDeferredEmails(): Promise<void> {
    try {
      const count = await this.notifications.sendDeferredEmails(new Date());
      if (count > 0) {
        this.logger.log(`Sent ${count} deferred notification emails`);
      }
    } catch (error) {
      this.logger.error('Failed to send deferred notification emails', error);
    }
  }
}
