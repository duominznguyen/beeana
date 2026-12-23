import { Controller, Get } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import type { PublicSettings } from '@beeana/shared';
import { SettingsService } from './settings.service.js';

@Public()
@Controller('settings')
export class PublicSettingsController {
  constructor(private readonly settings: SettingsService) {}

  /** Giá trị cấu hình dùng trong câu chữ cho người dùng (chính sách hủy, hạn trả lời yêu cầu...) */
  @Get('public')
  publicSettings(): Promise<PublicSettings> {
    return this.settings.publicSettings();
  }
}
