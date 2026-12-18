import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AuthenticationRegistry,
  OidcAccountResolver,
  type OAuthTokens,
  type OidcProfile,
  type OidcResolveContext,
} from '@nestjs/authentication';
import { ErrorCode } from '@beeana/shared';
import { AppException } from '../common/errors/app.exception.js';
import type { Env } from '../config/env.js';
import { AuthProvider, type User } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { isGoogleEnabled } from './auth.config.js';

const PROVIDERS: Record<string, AuthProvider> = { google: AuthProvider.GOOGLE };

/**
 * Quyết định tài khoản Google thuộc về user nào (C1). Liên kết lưu theo cặp (provider, subject):
 * email có thể đổi, subject thì không.
 *
 * Gộp theo email chỉ khi cả hai phía đã xác minh email đó:
 * - Google phải xác minh, nếu không ai cũng tạo được tài khoản Google mang email của người khác.
 * - Tài khoản Beeana cũng phải xác minh, nếu không người đăng ký trước bằng email của nạn nhân
 *   (với mật khẩu tự chọn) sẽ dùng chung tài khoản khi nạn nhân đăng nhập Google
 *   (chiếm tài khoản trước, account pre-hijacking).
 */
@Injectable()
export class AccountLinker extends OidcAccountResolver {
  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService<Env, true>,
    registry: AuthenticationRegistry,
  ) {
    super();
    // Handler và option `oidc` phải đi cùng nhau, nên chỉ đăng ký khi đã cấu hình Google
    if (isGoogleEnabled(config)) {
      registry.registerHandler('oidc', this);
    }
  }

  async resolveUser(
    profile: OidcProfile,
    _tokens: OAuthTokens,
    { linkTo }: OidcResolveContext,
  ) {
    const provider = PROVIDERS[profile.provider];
    if (!provider) {
      return null;
    }
    const identity = { provider, providerAccountId: profile.subject };
    const linked = await this.prisma.authAccount.findUnique({
      where: { provider_providerAccountId: identity },
      include: { user: true },
    });

    // "Kết nối Google" từ trang tài khoản: gắn vào user đang đăng nhập
    if (linkTo) {
      if (linked && linked.userId !== linkTo.id) {
        throw new AppException(
          ErrorCode.OAUTH_ACCOUNT_IN_USE,
          'This Google account belongs to another user',
          HttpStatus.CONFLICT,
        );
      }
      if (!linked) {
        await this.prisma.authAccount.create({
          data: { ...identity, userId: linkTo.id, email: profile.email ?? null },
        });
      }
      return { id: linkTo.id };
    }

    // Đã từng đăng nhập bằng tài khoản Google này
    if (linked) {
      return this.signInAs(linked.user);
    }

    // Lần đầu: chỉ tin email mà Google đã xác minh
    if (!profile.email || !profile.emailVerified) {
      throw new AppException(
        ErrorCode.OAUTH_EMAIL_UNVERIFIED,
        'Google has not verified this email address',
        HttpStatus.FORBIDDEN,
      );
    }
    const email = profile.email.trim().normalize('NFC').toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });

    if (!existing) {
      const { firstName, lastName } = namesOf(profile, email);
      const user = await this.prisma.user.create({
        data: {
          email,
          // Google đã chứng minh chủ sở hữu email
          emailVerifiedAt: new Date(),
          firstName,
          lastName,
          authAccounts: { create: { ...identity, email } },
        },
      });
      return { id: user.id };
    }

    if (!existing.emailVerifiedAt) {
      throw new AppException(
        ErrorCode.OAUTH_ACCOUNT_UNVERIFIED,
        'Sign in with your password and verify your email before using Google',
        HttpStatus.FORBIDDEN,
      );
    }
    const user = this.signInAs(existing);
    await this.prisma.authAccount.create({
      data: { ...identity, userId: existing.id, email },
    });
    return user;
  }

  private signInAs(user: User) {
    if (user.status !== 'ACTIVE') {
      throw new AppException(ErrorCode.ACCOUNT_SUSPENDED, 'Account is suspended', HttpStatus.FORBIDDEN);
    }
    return { id: user.id };
  }
}

/** Tên lấy từ Google; thiếu thì tách từ tên hiển thị, cuối cùng là phần trước @ của email. */
function namesOf(profile: OidcProfile, email: string) {
  const given = stringClaim(profile.claims.given_name);
  const family = stringClaim(profile.claims.family_name);
  if (given) {
    return { firstName: given, lastName: family ?? '' };
  }
  const parts = (profile.name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length > 0) {
    // Tên tiếng Việt: tên gọi đứng cuối
    return { firstName: parts.at(-1)!, lastName: parts.slice(0, -1).join(' ') };
  }
  return { firstName: email.split('@')[0], lastName: '' };
}

function stringClaim(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, 50) : undefined;
}
