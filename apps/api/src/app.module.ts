import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { MailModule } from '@nestjs/mail';
import { ScheduleModule } from '@nestjs/schedule';
import { StorageModule } from '@nestjs/storage';
import { ApiExceptionFilter } from './common/errors/api-exception.filter.js';
import { createValidationPipe } from './common/errors/validation.js';
import { envSchema } from './config/env.js';
import { HealthController } from './health/health.controller.js';
import { createMailOptions } from './mail/mail.config.js';
import { NoticeMail } from './mail/notice.mail.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { createStorageOptions } from './storage/storage.config.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validationSchema: envSchema }),
    PrismaModule,
    StorageModule.forRootAsync({
      isGlobal: true,
      inject: [ConfigService],
      useFactory: createStorageOptions,
    }),
    MailModule.forRootAsync({
      isGlobal: true,
      inject: [ConfigService],
      useFactory: createMailOptions,
    }),
    // Cron job của các giai đoạn sau (hết hạn booking, payout, công bố đánh giá...)
    ScheduleModule.forRoot(),
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_PIPE, useFactory: createValidationPipe },
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
    NoticeMail,
  ],
})
export class AppModule {}
