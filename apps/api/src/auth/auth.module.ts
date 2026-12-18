import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module.js';
import { AccountLinker } from './account-linker.js';
import { AuthController } from './auth.controller.js';
import { PasswordResetMail, VerifyEmailMail } from './auth.mails.js';
import { CredentialsService } from './credentials.service.js';
import { EmailVerificationController } from './email-verification.controller.js';
import { EmailVerificationMailer } from './email-verification.mailer.js';
import { OidcController } from './oidc.controller.js';
import { PasswordResetController } from './password-reset.controller.js';
import { PasswordResetMailer } from './password-reset.mailer.js';
import { PrismaAuthenticationStore } from './prisma-authentication.store.js';
import { SessionAuth } from './session-auth.provider.js';
import { SignInTracker } from './sign-in-tracker.js';

/**
 * Đăng ký, đăng nhập (mật khẩu, Google), xác minh email, đặt lại mật khẩu (C1).
 * Cấu hình của @nestjs/authentication nằm ở auth.config.ts; provider, handler và store
 * ở đây tự đăng ký với package trong constructor.
 */
@Module({
  imports: [UsersModule],
  controllers: [
    AuthController,
    EmailVerificationController,
    PasswordResetController,
    OidcController,
  ],
  providers: [
    PrismaAuthenticationStore,
    SessionAuth,
    CredentialsService,
    EmailVerificationMailer,
    PasswordResetMailer,
    AccountLinker,
    VerifyEmailMail,
    PasswordResetMail,
    SignInTracker,
  ],
})
export class AuthModule {}
