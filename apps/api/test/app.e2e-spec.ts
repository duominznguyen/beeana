import { Body, Controller, Get, HttpStatus, Post } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Public } from '@nestjs/authentication';
import { ErrorCode } from '@beeana/shared';
import request from 'supertest';
import { z } from 'zod';
import { AppException } from '../src/common/errors/app.exception.js';
import { createTestApp } from './helpers.js';

const bookingDraftSchema = z.object({
  email: z.email(),
  nights: z.number().int().min(1),
});

/** Controller chỉ dùng trong test, để kiểm tra pipe, filter và JSON replacer toàn cục */
@Public()
@Controller('__test')
class TestController {
  @Post('validate')
  validate(@Body({ schema: bookingDraftSchema }) body: z.infer<typeof bookingDraftSchema>) {
    return body;
  }

  @Get('bigint')
  bigint() {
    return { totalPrice: 2_550_000n };
  }

  @Get('app-error')
  appError() {
    throw new AppException('LISTING_NOT_AVAILABLE', 'Listing is not available', HttpStatus.CONFLICT);
  }
}

describe('App (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp({ controllers: [TestController] });
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health trả ok khi kết nối được database và kho file', () => {
    return request(app.getHttpServer())
      .get('/health')
      .expect(200)
      .expect({ status: 'ok', database: 'up', storage: 'up' });
  });

  it('gắn header bảo mật và bỏ X-Powered-By, kể cả với response lỗi', async () => {
    for (const path of ['/health', '/khong-ton-tai']) {
      const res = await request(app.getHttpServer()).get(path);
      expect(res.headers).toMatchObject({
        'x-content-type-options': 'nosniff',
        'x-frame-options': 'SAMEORIGIN',
        'referrer-policy': 'no-referrer',
        'cross-origin-resource-policy': 'same-origin',
      });
      expect(res.headers['content-security-policy']).toContain("default-src 'self'");
      // HSTS do proxy đặt khi chạy HTTPS
      expect(res.headers).not.toHaveProperty('strict-transport-security');
      expect(res.headers).not.toHaveProperty('x-powered-by');
    }
  });

  it('trả X-Request-Id: giữ id hợp lệ từ proxy, tự sinh khi thiếu hoặc lạ', async () => {
    const generated = await request(app.getHttpServer()).get('/health').expect(200);
    expect(generated.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    const forwarded = await request(app.getHttpServer())
      .get('/health')
      .set('X-Request-Id', 'caddy-1234abcd')
      .expect(200);
    expect(forwarded.headers['x-request-id']).toBe('caddy-1234abcd');
    const odd = await request(app.getHttpServer())
      .get('/health')
      .set('X-Request-Id', 'xin chào <script>')
      .expect(200);
    expect(odd.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('trả VALIDATION_FAILED kèm lỗi từng trường khi body sai schema', async () => {
    const res = await request(app.getHttpServer())
      .post('/__test/validate')
      .send({ email: 'not-an-email', nights: 0 })
      .expect(400);

    expect(res.body.error.code).toBe(ErrorCode.VALIDATION_FAILED);
    expect(res.body.error.issues.map((i: { path: string }) => i.path).sort()).toEqual([
      'email',
      'nights',
    ]);
  });

  it('cho qua body hợp lệ', () => {
    return request(app.getHttpServer())
      .post('/__test/validate')
      .send({ email: 'khach@beeana.vn', nights: 3 })
      .expect(201)
      .expect({ email: 'khach@beeana.vn', nights: 3 });
  });

  it('chuyển BigInt sang number trong response', () => {
    return request(app.getHttpServer())
      .get('/__test/bigint')
      .expect(200)
      .expect({ totalPrice: 2550000 });
  });

  it('trả mã nghiệp vụ của AppException', () => {
    return request(app.getHttpServer())
      .get('/__test/app-error')
      .expect(409)
      .expect({
        error: { code: 'LISTING_NOT_AVAILABLE', message: 'Listing is not available' },
      });
  });

  it('route không tồn tại cũng trả đúng định dạng lỗi', async () => {
    const res = await request(app.getHttpServer()).get('/khong-ton-tai').expect(404);
    expect(res.body.error.code).toBe(ErrorCode.NOT_FOUND);
  });
});
