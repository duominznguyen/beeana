import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { Throttle, minutes } from '@nestjs/throttler';
import {
  bookingPreviewQuerySchema,
  createBookingSchema,
  type BookingPreviewQuery,
  type CreatedBooking,
} from '@beeana/shared';
import type { z } from 'zod';
import type { AuthUser } from '../auth/auth-user.js';
import { BookingCheckoutService } from './booking-checkout.service.js';

/** Trang đặt phòng và bước giữ lịch (G4) */
@Can.Anyone()
@Controller('bookings')
export class BookingsController {
  constructor(private readonly checkout: BookingCheckoutService) {}

  @Get('preview')
  preview(
    @CurrentUser() user: AuthUser,
    @Query({ schema: bookingPreviewQuerySchema }) query: BookingPreviewQuery,
  ) {
    return this.checkout.preview(user.id, query);
  }

  // Mỗi lần gọi giữ lịch 15 phút: giới hạn chặt hơn mặc định
  @Post()
  @Throttle({ default: { limit: 10, ttl: minutes(1) } })
  create(
    @CurrentUser() user: AuthUser,
    @Body({ schema: createBookingSchema }) body: z.output<typeof createBookingSchema>,
  ): Promise<CreatedBooking> {
    return this.checkout.create(user.id, body);
  }

  @Post(':id/payment-attempts')
  @Throttle({ default: { limit: 20, ttl: minutes(1) } })
  retryPayment(@CurrentUser() user: AuthUser, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.checkout.retryPayment(user.id, id);
  }
}
