import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import {
  adminUsersQuerySchema,
  suspendUserSchema,
  type AdminUsersQuery,
  type SuspendUserInput,
} from '@beeana/shared';
import type { AuthUser } from '../auth/auth-user.js';
import { AdminPolicy } from './admin.policy.js';
import { AdminUsersService } from './admin-users.service.js';

const userId = new ParseUUIDPipe();

@Can(AdminPolicy, 'manageUsers')
@Controller('admin/users')
export class AdminUsersController {
  constructor(private readonly adminUsersService: AdminUsersService) {}

  @Get()
  list(@Query({ schema: adminUsersQuerySchema }) query: AdminUsersQuery) {
    return this.adminUsersService.list(query);
  }

  @Get(':id')
  detail(@Param('id', userId) id: string) {
    return this.adminUsersService.detail(id);
  }

  @Post(':id/suspend')
  @HttpCode(200)
  suspend(
    @CurrentUser() admin: AuthUser,
    @Param('id', userId) id: string,
    @Body({ schema: suspendUserSchema }) body: SuspendUserInput,
  ) {
    return this.adminUsersService.suspend(admin.id, id, body.reason);
  }

  @Post(':id/unsuspend')
  @HttpCode(200)
  unsuspend(@CurrentUser() admin: AuthUser, @Param('id', userId) id: string) {
    return this.adminUsersService.unsuspend(admin.id, id);
  }

  @Post(':id/grant-admin')
  @HttpCode(200)
  grantAdmin(@CurrentUser() admin: AuthUser, @Param('id', userId) id: string) {
    return this.adminUsersService.setRole(admin.id, id, 'ADMIN');
  }

  @Post(':id/revoke-admin')
  @HttpCode(200)
  revokeAdmin(@CurrentUser() admin: AuthUser, @Param('id', userId) id: string) {
    return this.adminUsersService.setRole(admin.id, id, 'USER');
  }
}
