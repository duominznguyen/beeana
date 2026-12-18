import type { NestExpressApplication } from '@nestjs/platform-express';
import { ErrorCode } from '@beeana/shared';
import request from 'supertest';
import { createTestApp, uniqueEmail } from './helpers.js';

describe('Rate limiting (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp({ throttle: true });
  });

  afterAll(async () => {
    await app.close();
  });

  it('allows 5 sign-in attempts per account every 15 minutes', async () => {
    const email = uniqueEmail('throttle');
    for (let attempt = 0; attempt < 5; attempt++) {
      await request(app.getHttpServer())
        .post('/auth/sign-in')
        .send({ email, password: 'sai-mat-khau' })
        .expect(401);
    }
    const res = await request(app.getHttpServer())
      .post('/auth/sign-in')
      .send({ email, password: 'sai-mat-khau' })
      .expect(429);
    expect(res.body.error.code).toBe(ErrorCode.RATE_LIMITED);

    // Tài khoản khác không bị ảnh hưởng
    await request(app.getHttpServer())
      .post('/auth/sign-in')
      .send({ email: uniqueEmail('throttle-other'), password: 'sai-mat-khau' })
      .expect(401);
  });
});
