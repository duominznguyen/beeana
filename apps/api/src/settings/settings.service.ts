import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

/**
 * Giá trị mặc định khi bảng SystemSetting chưa có key (vd chưa chạy seed).
 * Phải khớp với prisma/seed.ts và docs/FEATURES.md mục 5.
 */
const DEFAULTS = {
  'discount.weeklyMinNights': 7,
  'discount.monthlyMinNights': 28,
  'discount.newListingPromo': { percent: 20, bookings: 3 },
} satisfies Record<string, unknown>;

type SettingKey = keyof typeof DEFAULTS;

/** Đọc cấu hình hệ thống do admin chỉnh (A6) */
@Injectable()
export class SettingsService {
  private readonly logger = new Logger(SettingsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async get<K extends SettingKey>(key: K): Promise<(typeof DEFAULTS)[K]> {
    const row = await this.prisma.systemSetting.findUnique({ where: { key } });
    if (!row) {
      this.logger.warn(`System setting "${key}" is missing, using the default (run db:seed)`);
      return DEFAULTS[key];
    }
    return row.value as (typeof DEFAULTS)[K];
  }
}
