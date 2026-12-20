import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { BookingTransitionsService } from './booking-transitions.service.js';

/**
 * Việc định kỳ của booking. Mỗi việc chọn dòng bằng FOR UPDATE SKIP LOCKED, nên nhiều tiến trình
 * API cùng chạy cũng không xử lý trùng. Tắt lịch chạy bằng CRON_ENABLED=false; test gọi thẳng
 * expireOverdue() / completeFinishedStays().
 */
@Injectable()
export class BookingsJobs {
  private readonly logger = new Logger(BookingsJobs.name);

  constructor(private readonly transitions: BookingTransitionsService) {}

  @Cron(CronExpression.EVERY_MINUTE, { name: 'bookings.expire', waitForCompletion: true })
  async runExpiry(): Promise<void> {
    try {
      const { payments, requests } = await this.expireOverdue(new Date());
      if (payments + requests > 0) {
        this.logger.log(`Expired ${payments} unpaid bookings and ${requests} unanswered requests`);
      }
    } catch (error) {
      this.logger.error('Failed to expire overdue bookings', error);
    }
  }

  @Cron(CronExpression.EVERY_HOUR, { name: 'bookings.complete', waitForCompletion: true })
  async runCompletion(): Promise<void> {
    try {
      const count = await this.completeFinishedStays(new Date());
      if (count > 0) {
        this.logger.log(`Completed ${count} stays`);
      }
    } catch (error) {
      this.logger.error('Failed to complete finished stays', error);
    }
  }

  /** Booking quá hạn thanh toán (nhả lịch) và yêu cầu host chưa trả lời kịp (nhả tiền giữ) */
  async expireOverdue(now: Date): Promise<{ payments: number; requests: number }> {
    const payments = await this.transitions.expireOverduePayments(now);
    const requests = await this.transitions.expireOverdueRequests(now);
    return { payments, requests };
  }

  /** Booking đã qua giờ trả phòng thành COMPLETED */
  completeFinishedStays(now: Date): Promise<number> {
    return this.transitions.completeFinishedStays(now);
  }
}
