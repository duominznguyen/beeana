import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { AuthenticationEvents } from '@nestjs/authentication';
import type { Subscription } from 'rxjs';
import { PrismaService } from '../prisma/prisma.service.js';

/** Ghi lại lần đăng nhập gần nhất (admin xem ở danh sách user), mọi cách đăng nhập. */
@Injectable()
export class SignInTracker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SignInTracker.name);
  private subscription?: Subscription;

  constructor(
    private readonly events: AuthenticationEvents,
    private readonly prisma: PrismaService,
  ) {}

  onModuleInit() {
    this.subscription = this.events.events$.subscribe((event) => {
      if (event.type !== 'sign-in') {
        return;
      }
      this.prisma.user
        .update({ where: { id: event.userId }, data: { lastLoginAt: new Date() } })
        .catch((error: unknown) => this.logger.warn(`Could not record sign-in: ${String(error)}`));
    });
  }

  onModuleDestroy() {
    this.subscription?.unsubscribe();
  }
}
