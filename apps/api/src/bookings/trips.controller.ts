import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { cancelBookingSchema, tripsQuerySchema, type TripsQuery } from '@beeana/shared';
import type { z } from 'zod';
import type { AuthUser } from '../auth/auth-user.js';
import { BookingTransitionsService } from './booking-transitions.service.js';
import { TripsService } from './trips.service.js';

const uuid = new ParseUUIDPipe();

/** Chuyến đi của khách (G5) */
@Can.Anyone()
@Controller('trips')
export class TripsController {
  constructor(
    private readonly trips: TripsService,
    private readonly transitions: BookingTransitionsService,
  ) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query({ schema: tripsQuerySchema }) query: TripsQuery) {
    return this.trips.list(user.id, query);
  }

  @Get(':id')
  detail(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string) {
    return this.trips.detail(user.id, id);
  }

  @Get(':id/cancellation-preview')
  cancellationPreview(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string) {
    return this.trips.cancellationPreview(user.id, id);
  }

  /** Hủy booking đã xác nhận, hoặc rút yêu cầu còn chờ host */
  @Post(':id/cancel')
  @HttpCode(200)
  async cancel(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Body({ schema: cancelBookingSchema }) body: z.output<typeof cancelBookingSchema>,
  ) {
    await this.transitions.cancelByGuest(user.id, id, body.reason);
    return this.trips.detail(user.id, id);
  }
}
