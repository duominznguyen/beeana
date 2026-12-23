import { Body, Controller, Get, Put } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { updateSettingSchema, type AdminSettings, type UpdateSettingInput } from '@beeana/shared';
import type { AuthUser } from '../auth/auth-user.js';
import { SettingsService } from '../settings/settings.service.js';
import { AdminPolicy } from './admin.policy.js';

@Can(AdminPolicy, 'manageSettings')
@Controller('admin/settings')
export class AdminSettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  list(): Promise<AdminSettings> {
    return this.settings.adminSettings();
  }

  /** Lưu một cấu hình rồi trả lại toàn bộ để trang cấu hình hiện giá trị mới */
  @Put()
  async update(
    @CurrentUser() admin: AuthUser,
    @Body({ schema: updateSettingSchema }) body: UpdateSettingInput,
  ): Promise<AdminSettings> {
    await this.settings.set(admin.id, body);
    return this.settings.adminSettings();
  }
}
