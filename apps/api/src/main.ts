import { ConsoleLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule, ObserveInstrument } from './app.module.js';
import { configureApp } from './app.setup.js';
import type { Env } from './config/env.js';

/** Không bao giờ ghi các thuộc tính này ra log (giá trị object, metadata) */
const LOG_REDACT = [
  'password',
  'token',
  'authorization',
  'cookie',
  'secret',
  'accountNumber',
];

async function bootstrap() {
  // NODE_ENV của production đặt ở môi trường (Docker), không nằm trong .env
  const production = process.env.NODE_ENV === 'production';
  const app = configureApp(
    await NestFactory.create<NestExpressApplication>(AppModule, {
      instrument: ObserveInstrument,
      // Production: mỗi dòng log là một object JSON để gom và lọc; khi dev: chữ có màu dễ đọc
      logger: new ConsoleLogger({
        json: production,
        flattenParams: true,
        redact: LOG_REDACT,
      }),
    }),
  );
  const config = app.get<ConfigService<Env, true>>(ConfigService);

  // Tài liệu API (OpenAPI) tại /docs, sinh từ schema zod của từng route. Không bật trên production.
  if (config.get('NODE_ENV', { infer: true }) !== 'production') {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('Beeana API')
        .setVersion('0.1.0')
        .build(),
    );
    SwaggerModule.setup('docs', app, document);
  }

  await app.listen(config.get('PORT', { infer: true }));
}
await bootstrap();
