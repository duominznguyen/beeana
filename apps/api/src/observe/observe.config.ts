import type { ConfigService } from '@nestjs/config';
import type { ObserveOptions } from '@nestjs/observe';
import type { Env } from '../config/env.js';

/** Tên của API trên dashboard NestJS Observe */
export const OBSERVE_SERVICE_ID = 'beeana-api';

/**
 * NestJS Observe chỉ chạy khi đã có cặp khóa (`npx @nestjs/observe link` ghi vào .env), và không bao
 * giờ chạy trong test. Không chạy thì không có worker thread, không gửi request nào ra ngoài.
 */
export function createObserveOptions(config: ConfigService<Env, true>): ObserveOptions {
  const appKey = config.get('OBSERVE_APP_KEY', { infer: true });
  const appSecret = config.get('OBSERVE_APP_SECRET', { infer: true });
  return {
    serviceId: OBSERVE_SERVICE_ID,
    enabled: Boolean(appKey && appSecret) && config.get('NODE_ENV', { infer: true }) !== 'test',
    appKey,
    appSecret,
  };
}
