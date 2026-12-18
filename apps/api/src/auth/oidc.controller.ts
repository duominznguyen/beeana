import {
  Controller,
  Get,
  Logger,
  NotFoundException,
  Param,
  Query,
  Redirect,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OidcService, Public } from '@nestjs/authentication';
import { DEFAULT_LOCALE, ErrorCode } from '@beeana/shared';
import { AppException } from '../common/errors/app.exception.js';
import type { Env } from '../config/env.js';
import { isGoogleEnabled } from './auth.config.js';

/**
 * Đăng nhập Google: /auth/oidc/google/login chuyển trình duyệt sang Google,
 * Google chuyển về /auth/oidc/google/callback. Cả hai đi qua <WEB_ORIGIN>/api,
 * nên mọi chuyển hướng tương đối (vd "/vi") đều về trang web.
 */
@Public()
@Controller('auth/oidc')
export class OidcController {
  private readonly logger = new Logger(OidcController.name);

  constructor(
    private readonly oidcService: OidcService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /**
   * Nút "Tiếp tục với Google" là link thường tới đây. `redirectTo` là đường dẫn tương đối
   * để quay về sau khi đăng nhập; `link=true` gắn Google vào tài khoản đang đăng nhập.
   */
  @Get(':provider/login')
  @Redirect()
  login(
    @Param('provider') provider: string,
    @Query('redirectTo') redirectTo?: string,
    @Query('link') link?: string,
  ) {
    this.ensureEnabled();
    return this.oidcService.start(provider, { redirectTo, link: link === 'true' });
  }

  /** Google chuyển trình duyệt về đây. Lỗi thì quay về trang đăng nhập kèm mã lỗi để web hiển thị. */
  @Get(':provider/callback')
  @Redirect()
  async callback(
    @Param('provider') provider: string,
    @Query() query: Record<string, string>,
  ) {
    this.ensureEnabled();
    try {
      return await this.oidcService.finish(provider, query);
    } catch (error) {
      const code = errorCodeOf(error);
      if (code === ErrorCode.OAUTH_FAILED) {
        this.logger.warn(`Google sign-in failed: ${String(error)}`);
      }
      return { url: `/${DEFAULT_LOCALE}/login?error=${code}` };
    }
  }

  private ensureEnabled() {
    if (!isGoogleEnabled(this.config)) {
      throw new NotFoundException('Google sign-in is not configured');
    }
  }
}

/**
 * Lỗi nghiệp vụ (tài khoản bị khóa, email chưa xác minh...) giữ nguyên mã. Còn lại (người dùng
 * bấm "Hủy" ở Google, callback giả mạo, Google không trả lời...) là OAUTH_FAILED.
 */
function errorCodeOf(error: unknown): string {
  return error instanceof AppException ? error.code : ErrorCode.OAUTH_FAILED;
}
