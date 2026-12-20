import { Module } from '@nestjs/common';
import { NoticeMail } from '../mail/notice.mail.js';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsJobs } from './notifications.jobs.js';
import { NotificationsService } from './notifications.service.js';

@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService, NotificationsJobs, NoticeMail],
  exports: [NotificationsService],
})
export class NotificationsModule {}
