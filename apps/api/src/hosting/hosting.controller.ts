import { Controller, Get } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthUser } from '../auth/auth-user.js';
import { HostTodayService } from './host-today.service.js';
import { SuperhostService } from './superhost.service.js';

/** Trang Hôm nay (H6) và tiến độ Superhost (H8) của host */
@Can.Anyone()
@Controller('host')
export class HostingController {
  constructor(
    private readonly today: HostTodayService,
    private readonly superhost: SuperhostService,
  ) {}

  @Get('today')
  summary(@CurrentUser() user: AuthUser) {
    return this.today.today(user.id);
  }

  @Get('superhost')
  superhostStatus(@CurrentUser() user: AuthUser) {
    return this.superhost.status(user.id);
  }
}
