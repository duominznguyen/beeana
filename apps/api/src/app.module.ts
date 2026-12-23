import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { AuthenticationModule } from '@nestjs/authentication';
import { AuthorizationModule } from '@nestjs/authorization';
import { MailModule } from '@nestjs/mail';
import { createObserveModule } from '@nestjs/observe';
import { ScheduleModule } from '@nestjs/schedule';
import { StorageModule } from '@nestjs/storage';
import { ThrottlerGuard, ThrottlerModule, minutes, normalizeIp } from '@nestjs/throttler';
import { AdminModule } from './admin/admin.module.js';
import { accountEmail } from './auth/account-email.js';
import { createAuthenticationOptions } from './auth/auth.config.js';
import { AuthModule } from './auth/auth.module.js';
import { BookingsModule } from './bookings/bookings.module.js';
import { ApiExceptionFilter } from './common/errors/api-exception.filter.js';
import { createValidationPipe } from './common/errors/validation.js';
import { envSchema, type Env } from './config/env.js';
import { GeocodingModule } from './geocoding/geocoding.module.js';
import { HostingModule } from './hosting/hosting.module.js';
import { HealthController } from './health/health.controller.js';
import { IdentityModule } from './identity/identity.module.js';
import { ListingsModule } from './listings/listings.module.js';
import { WishlistsModule } from './wishlists/wishlists.module.js';
import { createMailOptions } from './mail/mail.config.js';
import { MessagingModule } from './messaging/messaging.module.js';
import { NoticeMail } from './mail/notice.mail.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { createObserveOptions } from './observe/observe.config.js';
import { PayoutsModule } from './payouts/payouts.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { RealtimeModule } from './realtime/realtime.module.js';
import { ReportsModule } from './reports/reports.module.js';
import { ReviewsModule } from './reviews/reviews.module.js';
import { SettingsModule } from './settings/settings.module.js';
import { createStorageOptions } from './storage/storage.config.js';
import { UsersModule } from './users/users.module.js';

/** Trace, lỗi, log và số liệu gửi tới NestJS Observe; main.ts truyền `ObserveInstrument` cho NestFactory */
export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    // Đầu tiên, để tắt sau cùng và còn gửi được những gì các module khác vừa làm
    ObserveModule.forRootAsync({
      inject: [ConfigService],
      useFactory: createObserveOptions,
    }),
    ConfigModule.forRoot({ isGlobal: true, validationSchema: envSchema }),
    PrismaModule,
    SettingsModule,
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
    // Cron job (hết hạn booking, hoàn tất chuyến đi; sau này payout, công bố đánh giá...)
    ScheduleModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        cronJobs: config.get('CRON_ENABLED', { infer: true }),
      }),
    }),
    // Mỗi request tính vào cả hai giới hạn. Route đăng nhập, gửi email đặt giới hạn chặt hơn bằng @Throttle().
    ThrottlerModule.forRoot([
      // Theo IP, mọi route
      { name: 'default', ttl: minutes(1), limit: 100 },
      // Theo email + IP, ở route nào có email trong body (chống dò mật khẩu một tài khoản)
      {
        name: 'account',
        ttl: minutes(15),
        limit: 5,
        skipIf: (context) => !accountEmail(context.switchToHttp().getRequest()),
        getTracker: (req) => `${accountEmail(req)}|${normalizeIp(req.ip ?? '')}`,
      },
    ]),
    // Xác thực trước phân quyền: guard toàn cục chạy theo thứ tự import
    AuthenticationModule.forRootAsync({
      inject: [ConfigService],
      useFactory: createAuthenticationOptions,
    }),
    AuthorizationModule.forRoot(),
    // WebSocket: xác thực bằng cookie phiên nên đặt sau AuthenticationModule
    RealtimeModule,
    UsersModule,
    AuthModule,
    ListingsModule,
    GeocodingModule,
    WishlistsModule,
    IdentityModule,
    NotificationsModule,
    MessagingModule,
    ReviewsModule,
    BookingsModule,
    PayoutsModule,
    HostingModule,
    ReportsModule,
    AdminModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_PIPE, useFactory: createValidationPipe },
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
    // Đăng ký ở module gốc nên chạy trước guard xác thực: đoán mò cookie/token cũng bị tính lượt.
    // useExisting để test thay được guard (overrideProvider(ThrottlerGuard)).
    ThrottlerGuard,
    { provide: APP_GUARD, useExisting: ThrottlerGuard },
    NoticeMail,
  ],
})
export class AppModule {}
