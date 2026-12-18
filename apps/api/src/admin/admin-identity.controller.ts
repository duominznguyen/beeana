import { Body, Controller, Get, HttpCode, Ip, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import {
  adminIdentityQuerySchema,
  rejectIdentitySchema,
  type AdminIdentityQuery,
  type RejectIdentityInput,
} from '@beeana/shared';
import type { AuthUser } from '../auth/auth-user.js';
import { AdminPolicy } from './admin.policy.js';
import { AdminIdentityService } from './admin-identity.service.js';

const verificationId = new ParseUUIDPipe();

@Can(AdminPolicy, 'reviewIdentity')
@Controller('admin/identity-verifications')
export class AdminIdentityController {
  constructor(private readonly adminIdentityService: AdminIdentityService) {}

  @Get()
  list(@Query({ schema: adminIdentityQuerySchema }) query: AdminIdentityQuery) {
    return this.adminIdentityService.list(query);
  }

  /** Kèm URL xem ảnh giấy tờ; mỗi lần gọi đều được ghi log */
  @Get(':id')
  detail(
    @CurrentUser() admin: AuthUser,
    @Param('id', verificationId) id: string,
    @Ip() ip: string | undefined,
  ) {
    return this.adminIdentityService.detail(admin.id, id, ip ?? null);
  }

  @Post(':id/approve')
  @HttpCode(200)
  approve(
    @CurrentUser() admin: AuthUser,
    @Param('id', verificationId) id: string,
    @Ip() ip: string | undefined,
  ) {
    return this.adminIdentityService.approve(admin.id, id, ip ?? null);
  }

  @Post(':id/reject')
  @HttpCode(200)
  reject(
    @CurrentUser() admin: AuthUser,
    @Param('id', verificationId) id: string,
    @Body({ schema: rejectIdentitySchema }) body: RejectIdentityInput,
    @Ip() ip: string | undefined,
  ) {
    return this.adminIdentityService.reject(admin.id, id, body.reason, ip ?? null);
  }
}
