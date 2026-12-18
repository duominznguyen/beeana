import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { jsonReplacer } from './common/http/json.js';
import type { Env } from './config/env.js';

/**
 * Cấu hình dùng chung cho app thật (main.ts) và app trong test e2e,
 * để test chạy đúng như môi trường thật.
 * Pipe validation và exception filter đăng ký trong AppModule (APP_PIPE, APP_FILTER).
 */
export function configureApp(app: NestExpressApplication) {
  const config = app.get<ConfigService<Env, true>>(ConfigService);

  // BigInt (tiền) → number trong mọi response JSON
  app.set('json replacer', jsonReplacer);

  app.enableCors({
    origin: config.get('WEB_ORIGIN', { infer: true }),
    credentials: true,
  });
  app.enableShutdownHooks();
  return app;
}
