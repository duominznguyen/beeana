import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { PasswordResetService, Public } from '@nestjs/authentication';
import { Throttle, minutes } from '@nestjs/throttler';
import {
  ErrorCode,
  emailSchema,
  resetPasswordSchema,
  type EmailInput,
  type ResetPasswordInput,
} from '@beeana/shared';
import { AppException } from '../common/errors/app.exception.js';
import { accountEmail } from './account-email.js';

@Public()
@Controller('auth/password')
export class PasswordResetController {
  constructor(private readonly passwordResetService: PasswordResetService) {}

  /**
   * Luôn trả 202 ngay, dù email có tài khoản hay không: request() trả về trước khi tra email,
   * việc tìm tài khoản và gửi email diễn ra sau response. Nên không await.
   */
  @Throttle({
    default: { limit: 10, ttl: minutes(15) },
    // Theo email, từ mọi IP: không ai làm đầy hộp thư của người khác bằng link đặt lại được
    account: { limit: 3, ttl: minutes(15), getTracker: accountEmail },
  })
  @Post('forgot')
  @HttpCode(202)
  forgot(@Body({ schema: emailSchema }) body: EmailInput) {
    this.passwordResetService.request(body.email);
  }

  /**
   * Đặt mật khẩu mới từ link trong email. Thành công thì: link xác minh luôn email,
   * mọi phiên đăng nhập cũ bị đăng xuất, và trình duyệt này được đăng nhập lại.
   */
  @Post('reset')
  @HttpCode(200)
  async reset(@Body({ schema: resetPasswordSchema }) body: ResetPasswordInput) {
    const result = await this.passwordResetService.reset(body.token, body.password, {
      signIn: true,
    });
    if (!result) {
      throw new AppException(ErrorCode.INVALID_LINK, 'Invalid or expired link');
    }
    return { ok: true };
  }
}
