import { Module } from '@nestjs/common';
import { BookingMapper } from '../bookings/booking.mapper.js';
import { ListingsModule } from '../listings/listings.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { ReviewsJobs } from './reviews.jobs.js';
import { PublicReviewsController, ReviewsController } from './reviews.controller.js';
import { ReviewsService } from './reviews.service.js';

/**
 * Đánh giá hai chiều (G8). BookingsModule import module này để nhắc đánh giá khi chuyến đi hoàn tất
 * và hiện trạng thái đánh giá ở trang chuyến đi/đặt phòng; BookingMapper (không có trạng thái) được tạo
 * riêng ở đây để không import ngược BookingsModule.
 */
@Module({
  imports: [ListingsModule, NotificationsModule],
  controllers: [ReviewsController, PublicReviewsController],
  providers: [ReviewsService, ReviewsJobs, BookingMapper],
  exports: [ReviewsService],
})
export class ReviewsModule {}
