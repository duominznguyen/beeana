import { Body, Controller, Get, HttpCode, Logger, Post } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  Authenticate,
  CurrentUser,
  EmailVerificationService,
  Public,
  SignInService,
} from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { SkipThrottle, Throttle, hours, minutes } from '@nestjs/throttler';
import {
  signInSchema,
  signUpSchema,
  type AuthProviders,
  type SignInInput,
  type SignUpInput,
} from '@beeana/shared';
import type { Env } from '../config/env.js';
import { UsersService } from '../users/users.service.js';
import { isGoogleEnabled } from './auth.config.js';
import type { AuthUser } from './auth-user.js';
import { CredentialsService } from './credentials.service.js';

@Public()
@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly credentialsService: CredentialsService,
    private readonly signInService: SignInService,
    private readonly emailVerificationService: EmailVerificationService,
    private readonly usersService: UsersService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** Các cách đăng nhập đang bật (web ẩn nút Google khi chưa cấu hình). */
  @Get('providers')
  providers(): AuthProviders {
    return { google: isGoogleEnabled(this.config) };
  }

  /**
   * Đăng ký, đăng nhập luôn trên trình duyệt này, rồi gửi link xác minh email. Gửi email lỗi (SMTP hỏng)
   * thì chỉ ghi log: tài khoản đã tạo, người dùng bấm "Gửi lại" sau, không nhận 500 rồi bị báo email đã dùng.
   */
  @SkipThrottle({ account: true })
  @Throttle({ default: { limit: 10, ttl: hours(1) } })
  @Post('sign-up')
  async signUp(@Body({ schema: signUpSchema }) body: SignUpInput) {
    const user = await this.credentialsService.register(body);
    await this.signInService.signIn(user.id, { method: 'password' });
    await this.emailVerificationService.send(user).catch((error: unknown) => {
      this.logger.error(error, { userId: user.id, step: 'sign-up verification email' });
    });
    return this.usersService.getCurrentUser(user.id);
  }

  @Throttle({
    default: { limit: 30, ttl: minutes(15) },
    account: { limit: 5, ttl: minutes(15) },
  })
  @Post('sign-in')
  @HttpCode(200)
  async signIn(@Body({ schema: signInSchema }) body: SignInInput) {
    const user = await this.credentialsService.verify(body.email, body.password);
    await this.signInService.signIn(user.id, { method: 'password' });
    return this.usersService.getCurrentUser(user.id);
  }

  /** Đăng xuất trên trình duyệt này. Không có phiên thì cũng coi như đã đăng xuất. */
  @Post('sign-out')
  @HttpCode(204)
  async signOut() {
    await this.signInService.signOut();
  }

  /** Đăng xuất trên mọi thiết bị */
  @Authenticate()
  @Can.Anyone()
  @Post('sign-out-everywhere')
  @HttpCode(204)
  async signOutEverywhere(@CurrentUser() user: AuthUser) {
    await this.signInService.signOutEverywhere(user.id);
  }
}
