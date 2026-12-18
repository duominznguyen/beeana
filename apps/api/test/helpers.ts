import { type Type } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { InMemoryMailTransport, MailTransport } from '@nestjs/mail';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import { randomUUID } from 'node:crypto';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';

export interface TestAppOptions {
  controllers?: Type[];
  /** Giữ email trong bộ nhớ để test đọc lại, thay vì gửi qua SMTP (Mailpit) */
  mailbox?: InMemoryMailTransport;
  /** Giữ giới hạn tần suất (mặc định tắt, để các test không chặn lẫn nhau) */
  throttle?: boolean;
}

/**
 * Dựng app giống hệt main.ts (cùng AppModule và configureApp).
 * Test e2e cần hạ tầng dev đang chạy (pnpm infra:up), đã migrate, và apps/api/.env.
 */
export async function createTestApp(
  options: TestAppOptions = {},
): Promise<NestExpressApplication> {
  let builder = Test.createTestingModule({
    imports: [AppModule],
    controllers: options.controllers ?? [],
  })
    // scrypt mặc định tốn ~128 MiB và vài trăm ms mỗi lần hash: test dùng tham số rẻ hơn
    .overrideProvider(PasswordHasher)
    .useValue(new PasswordHasher({ logN: 10 }));
  if (options.mailbox) {
    builder = builder.overrideProvider(MailTransport).useValue(options.mailbox);
  }
  if (!options.throttle) {
    builder = builder.overrideProvider(ThrottlerGuard).useValue({ canActivate: () => true });
  }

  const app = configureApp(
    (await builder.compile()).createNestApplication<NestExpressApplication>(),
  );
  await app.init();
  return app;
}

/** Email không trùng giữa các lần chạy test (database dev dùng chung) */
export function uniqueEmail(label: string) {
  return `${label}-${randomUUID().slice(0, 8)}@test.beeana.local`;
}
