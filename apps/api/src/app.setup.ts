import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { jsonReplacer } from './common/http/json.js';
import type { Env } from './config/env.js';

/**
 * Cấu hình dùng chung cho app thật (main.ts) và app trong test e2e,
 * để test chạy đúng như môi trường thật.
 * Pipe validation, exception filter và các guard đăng ký trong AppModule.
 */
export function configureApp(app: NestExpressApplication) {
  const config = app.get<ConfigService<Env, true>>(ConfigService);

  // BigInt (tiền) → number trong mọi response JSON
  app.set('json replacer', jsonReplacer);
  // IP thật của người dùng khi API đứng sau proxy (giới hạn tần suất theo IP)
  app.set('trust proxy', parseTrustProxy(config.get('TRUST_PROXY', { infer: true })));

  // Trình duyệt gọi API qua <WEB_ORIGIN>/api (cùng origin, xem apps/web/next.config.ts) nên không cần CORS.
  // Chặn request thay đổi dữ liệu gửi từ trang của website khác (CSRF), kể cả route công khai.
  app.enableCsrfProtection({
    trustedOrigins: [config.get('WEB_ORIGIN', { infer: true }).replace(/\/$/, '')],
  });
  app.enableShutdownHooks();
  return app;
}

/** Express hiểu số là số proxy tin cậy, còn chuỗi là danh sách IP/subnet ("loopback", "10.0.0.0/8"...). */
function parseTrustProxy(value: string): boolean | number | string {
  if (value === 'true' || value === 'false') {
    return value === 'true';
  }
  return /^\d+$/.test(value) ? Number(value) : value;
}
