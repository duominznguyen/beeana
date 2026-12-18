import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import {
  adminListingsQuerySchema,
  listingModerationSchema,
  type AdminListingsQuery,
  type ListingModerationInput,
} from '@beeana/shared';
import type { AuthUser } from '../auth/auth-user.js';
import { AdminPolicy } from './admin.policy.js';
import { AdminListingsService } from './admin-listings.service.js';

const listingId = new ParseUUIDPipe();

@Can(AdminPolicy, 'moderateListings')
@Controller('admin/listings')
export class AdminListingsController {
  constructor(private readonly adminListingsService: AdminListingsService) {}

  @Get()
  list(@Query({ schema: adminListingsQuerySchema }) query: AdminListingsQuery) {
    return this.adminListingsService.list(query);
  }

  @Get(':id')
  detail(@Param('id', listingId) id: string) {
    return this.adminListingsService.detail(id);
  }

  @Post(':id/approve')
  @HttpCode(200)
  approve(@CurrentUser() admin: AuthUser, @Param('id', listingId) id: string) {
    return this.adminListingsService.approve(admin.id, id);
  }

  @Post(':id/reject')
  @HttpCode(200)
  reject(
    @CurrentUser() admin: AuthUser,
    @Param('id', listingId) id: string,
    @Body({ schema: listingModerationSchema }) body: ListingModerationInput,
  ) {
    return this.adminListingsService.reject(admin.id, id, body.reason);
  }

  @Post(':id/suspend')
  @HttpCode(200)
  suspend(
    @CurrentUser() admin: AuthUser,
    @Param('id', listingId) id: string,
    @Body({ schema: listingModerationSchema }) body: ListingModerationInput,
  ) {
    return this.adminListingsService.suspend(admin.id, id, body.reason);
  }

  @Post(':id/restore')
  @HttpCode(200)
  restore(@CurrentUser() admin: AuthUser, @Param('id', listingId) id: string) {
    return this.adminListingsService.restore(admin.id, id);
  }
}
