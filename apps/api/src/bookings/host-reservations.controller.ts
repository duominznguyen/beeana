import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import {
  cancelBookingSchema,
  declineBookingSchema,
  hostReservationsQuerySchema,
  type HostReservationsQuery,
} from '@beeana/shared';
import type { z } from 'zod';
import type { AuthUser } from '../auth/auth-user.js';
import { BookingTransitionsService } from './booking-transitions.service.js';
import { HostReservationsService } from './host-reservations.service.js';

const uuid = new ParseUUIDPipe();

/** Đặt phòng của host (H4): xem, chấp nhận / từ chối yêu cầu, hủy */
@Can.Anyone()
@Controller('host/reservations')
export class HostReservationsController {
  constructor(
    private readonly reservations: HostReservationsService,
    private readonly transitions: BookingTransitionsService,
  ) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query({ schema: hostReservationsQuerySchema }) query: HostReservationsQuery,
  ) {
    return this.reservations.list(user.id, query);
  }

  @Get(':id')
  detail(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string) {
    return this.reservations.detail(user.id, id);
  }

  @Post(':id/accept')
  @HttpCode(200)
  async accept(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string) {
    await this.transitions.accept(user.id, id);
    return this.reservations.detail(user.id, id);
  }

  @Post(':id/decline')
  @HttpCode(200)
  async decline(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Body({ schema: declineBookingSchema }) body: z.output<typeof declineBookingSchema>,
  ) {
    await this.transitions.decline(user.id, id, body.reason);
    return this.reservations.detail(user.id, id);
  }

  /** Host hủy booking đã xác nhận: khách được hoàn 100% */
  @Post(':id/cancel')
  @HttpCode(200)
  async cancel(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Body({ schema: cancelBookingSchema }) body: z.output<typeof cancelBookingSchema>,
  ) {
    await this.transitions.cancelByHost(user.id, id, body.reason);
    return this.reservations.detail(user.id, id);
  }
}
