import { Module } from '@nestjs/common';
import { BookingMapper } from '../bookings/booking.mapper.js';
import { ListingsModule } from '../listings/listings.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { ConversationMapper } from './conversation.mapper.js';
import { ConversationsController } from './conversations.controller.js';
import { ConversationsService } from './conversations.service.js';

/**
 * Nhắn tin (G7, H5). BookingsModule import module này để ghi tin hệ thống khi có sự kiện booking;
 * BookingMapper (không có trạng thái) được tạo riêng ở đây để không import ngược BookingsModule.
 */
@Module({
  imports: [ListingsModule, NotificationsModule],
  controllers: [ConversationsController],
  providers: [ConversationsService, ConversationMapper, BookingMapper],
  exports: [ConversationsService],
})
export class MessagingModule {}
