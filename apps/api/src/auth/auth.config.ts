import type { ConfigService } from '@nestjs/config';
import { google, type AuthenticationModuleOptions } from '@nestjs/authentication';
import { DEFAULT_LOCALE } from '@beeana/shared';
import type { Env } from '../config/env.js';

export function isGoogleEnabled(config: ConfigService<Env, true>) {
  return Boolean(
    config.get('GOOGLE_CLIENT_ID', { infer: true }) &&
      config.get('GOOGLE_CLIENT_SECRET', { infer: true }),
  );
}

/**
 * Cấu hình @nestjs/authentication. Trình duyệt gọi API qua <WEB_ORIGIN>/api (cùng origin với web),
 * nên cookie phiên, trang trong link email và URL callback Google đều nằm trên origin của web.
 */
export function createAuthenticationOptions(
  config: ConfigService<Env, true>,
): AuthenticationModuleOptions {
  const webOrigin = config.get('WEB_ORIGIN', { infer: true }).replace(/\/$/, '');
  const clientId = config.get('GOOGLE_CLIENT_ID', { infer: true });
  const clientSecret = config.get('GOOGLE_CLIENT_SECRET', { infer: true });

  return {
    session: {
      // Đăng xuất sau 30 ngày dù vẫn dùng, hoặc sau 14 ngày không dùng
      absoluteTtl: '30d',
      idleTtl: '14d',
      // Request qua Next.js mang Origin của web, khác Host mà API nhận được
      trustedOrigins: [webOrigin],
      // Hiện ở trang quản lý phiên đăng nhập
      metadata: (request) => ({
        userAgent: request.headers['user-agent'] ?? null,
        ip: request.ip ?? null,
      }),
    },
    // Trang web nhận ?token=… rồi POST lại cho API. Không kèm ngôn ngữ: web tự chuyển sang /vi/…
    emailVerification: { url: `${webOrigin}/verify-email`, ttl: '24h' },
    passwordReset: { url: `${webOrigin}/reset-password`, ttl: '1h' },
    ...(clientId &&
      clientSecret && {
        oidc: {
          callbackUrl: `${webOrigin}/api/auth/oidc/:provider/callback`,
          providers: { google: google({ clientId, clientSecret }) },
          redirectAfterLogin: `/${DEFAULT_LOCALE}`,
        },
      }),
  };
}
