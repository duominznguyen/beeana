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

/** Giữ giá trị đã đọc trong khoảng này: tìm kiếm đọc cấu hình ở mọi request */
const CACHE_TTL_MS = 60_000;

/** Đọc cấu hình hệ thống do admin chỉnh (A6). Thay đổi có hiệu lực sau tối đa CACHE_TTL_MS. */
@Injectable()
export class SettingsService {
  private readonly logger = new Logger(SettingsService.name);
  private readonly cache = new Map<SettingKey, { value: unknown; expiresAt: number }>();
  /** Chỉ cảnh báo thiếu key một lần cho mỗi key */
  private readonly warned = new Set<SettingKey>();

  constructor(private readonly prisma: PrismaService) {}

  async get<K extends SettingKey>(key: K): Promise<(typeof DEFAULTS)[K]> {
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value as (typeof DEFAULTS)[K];
    }
    const row = await this.prisma.systemSetting.findUnique({ where: { key } });
    if (!row && !this.warned.has(key)) {
      this.warned.add(key);
      this.logger.warn(`System setting "${key}" is missing, using the default (run db:seed)`);
    }
    const value = row ? (row.value as (typeof DEFAULTS)[K]) : DEFAULTS[key];
    this.cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
    return value;
  }

  /** Bỏ giá trị đã giữ (gọi sau khi admin sửa cấu hình) */
  invalidate(key?: SettingKey): void {
    if (key) {
      this.cache.delete(key);
    } else {
      this.cache.clear();
    }
  }
}
