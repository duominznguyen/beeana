import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import { adminBookingsQuerySchema, type AdminBookingsQuery } from '@beeana/shared';
import { AdminPolicy } from './admin.policy.js';
import { AdminBookingsService } from './admin-bookings.service.js';

@Can(AdminPolicy, 'manageBookings')
@Controller('admin/bookings')
export class AdminBookingsController {
  constructor(private readonly adminBookingsService: AdminBookingsService) {}

  @Get()
  list(@Query({ schema: adminBookingsQuerySchema }) query: AdminBookingsQuery) {
    return this.adminBookingsService.list(query);
  }

  @Get(':id')
  detail(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.adminBookingsService.detail(id);
  }
}
