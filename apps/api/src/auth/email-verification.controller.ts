import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { CurrentUser, EmailVerificationService, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { Throttle, minutes } from '@nestjs/throttler';
import { ErrorCode, verifyEmailSchema, type VerifyEmailInput } from '@beeana/shared';
import { AppException } from '../common/errors/app.exception.js';
import type { AuthUser } from './auth-user.js';

@Controller('auth/email')
export class EmailVerificationController {
  constructor(private readonly emailVerificationService: EmailVerificationService) {}

  /**
   * Trang mà link trong email mở ra sẽ POST token lên đây. Không xác minh bằng GET:
   * trình quét email và bản xem trước link sẽ mở link và dùng mất token trước người dùng.
   */
  @Public()
  @Post('verify')
  @HttpCode(200)
  async verify(@Body({ schema: verifyEmailSchema }) body: VerifyEmailInput) {
    const verified = await this.emailVerificationService.verify(body.token);
    if (!verified) {
      throw new AppException(ErrorCode.INVALID_LINK, 'Invalid or expired link');
    }
    return { email: verified.email, emailVerified: true };
  }

  /** "Gửi lại email xác minh", tới email hiện tại của user đang đăng nhập. */
  @Can.Anyone()
  @Throttle({ default: { limit: 5, ttl: minutes(15) } })
  @Post('verification')
  @HttpCode(202)
  async resend(@CurrentUser() user: AuthUser) {
    if (user.emailVerified) {
      throw new AppException(
        ErrorCode.EMAIL_ALREADY_VERIFIED,
        'Email address already verified',
        HttpStatus.CONFLICT,
      );
    }
    await this.emailVerificationService.send(user);
  }
}
