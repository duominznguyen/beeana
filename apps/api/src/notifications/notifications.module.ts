import { Module } from '@nestjs/common';
import { NoticeMail } from '../mail/notice.mail.js';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsService } from './notifications.service.js';

@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService, NoticeMail],
  exports: [NotificationsService],
})
export class NotificationsModule {}
