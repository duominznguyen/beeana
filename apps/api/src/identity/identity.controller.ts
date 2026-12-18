import { Body, Controller, Get, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import {
  identitySubmitSchema,
  identityUploadRequestSchema,
  type IdentitySubmitInput,
  type IdentityUploadRequest,
} from '@beeana/shared';
import type { AuthUser } from '../auth/auth-user.js';
import { IdentityService } from './identity.service.js';

/** Xác minh danh tính của chính user đang đăng nhập (C8) */
@Can.Anyone()
@Controller('me/identity-verification')
export class IdentityController {
  constructor(private readonly identityService: IdentityService) {}

  @Get()
  get(@CurrentUser() user: AuthUser) {
    return this.identityService.getMine(user.id);
  }

  /** Xin URL ký sẵn để upload một ảnh (mặt trước, mặt sau hoặc selfie) lên bucket private */
  @Post('uploads')
  createUpload(
    @CurrentUser() user: AuthUser,
    @Body({ schema: identityUploadRequestSchema }) body: IdentityUploadRequest,
  ) {
    return this.identityService.createUpload(user.id, body);
  }

  @Post()
  submit(
    @CurrentUser() user: AuthUser,
    @Body({ schema: identitySubmitSchema }) body: IdentitySubmitInput,
  ) {
    return this.identityService.submit(user.id, body);
  }
}
