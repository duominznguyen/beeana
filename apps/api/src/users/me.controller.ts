import { Body, Controller, Delete, Get, Patch, Post, Put } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import {
  avatarConfirmSchema,
  avatarUploadRequestSchema,
  updateProfileSchema,
  type AvatarConfirmInput,
  type AvatarUploadRequest,
  type UpdateProfileInput,
} from '@beeana/shared';
import type { AuthUser } from '../auth/auth-user.js';
import { UsersService } from './users.service.js';

/** Tài khoản của user đang đăng nhập: ai đăng nhập cũng dùng được, chỉ trên chính mình. */
@Can.Anyone()
@Controller('me')
export class MeController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  me(@CurrentUser() user: AuthUser) {
    return this.usersService.getCurrentUser(user.id);
  }

  @Patch()
  update(
    @CurrentUser() user: AuthUser,
    @Body({ schema: updateProfileSchema }) body: UpdateProfileInput,
  ) {
    return this.usersService.updateProfile(user.id, body);
  }

  /** Bước 1: xin URL ký sẵn để upload ảnh đại diện. */
  @Post('avatar/upload')
  createAvatarUpload(
    @CurrentUser() user: AuthUser,
    @Body({ schema: avatarUploadRequestSchema }) body: AvatarUploadRequest,
  ) {
    return this.usersService.createAvatarUpload(user.id, body);
  }

  /** Bước 2: sau khi PUT ảnh lên xong, báo key để gắn làm ảnh đại diện. */
  @Put('avatar')
  confirmAvatar(
    @CurrentUser() user: AuthUser,
    @Body({ schema: avatarConfirmSchema }) body: AvatarConfirmInput,
  ) {
    return this.usersService.confirmAvatar(user.id, body.key);
  }

  @Delete('avatar')
  removeAvatar(@CurrentUser() user: AuthUser) {
    return this.usersService.removeAvatar(user.id);
  }
}
