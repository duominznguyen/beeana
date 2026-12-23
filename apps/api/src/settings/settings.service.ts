import { Injectable, Logger } from '@nestjs/common';
import {
  EDITABLE_SETTING_KEYS,
  type AdminSettingEntry,
  type AdminSettings,
  type PublicSettings,
  type UpdateSettingInput,
} from '@beeana/shared';
import { writeAudit } from '../audit/audit.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SETTING_DEFAULTS, type SettingKey, type SettingValue } from './setting-defaults.js';

/** Giữ giá trị đã đọc trong khoảng này: tìm kiếm đọc cấu hình ở mọi request */
const CACHE_TTL_MS = 60_000;

/**
 * Cấu hình hệ thống do admin chỉnh (A6). Admin lưu thì tiến trình này dùng ngay giá trị mới;
 * tiến trình khác (nếu chạy nhiều instance) thấy sau tối đa CACHE_TTL_MS.
 */
@Injectable()
export class SettingsService {
  private readonly logger = new Logger(SettingsService.name);
  private readonly cache = new Map<SettingKey, { value: unknown; expiresAt: number }>();
  /** Chỉ cảnh báo thiếu key một lần cho mỗi key */
  private readonly warned = new Set<SettingKey>();

  constructor(private readonly prisma: PrismaService) {}

  async get<K extends SettingKey>(key: K): Promise<SettingValue<K>> {
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value as SettingValue<K>;
    }
    const row = await this.prisma.systemSetting.findUnique({ where: { key } });
    if (!row && !this.warned.has(key)) {
      this.warned.add(key);
      this.logger.warn(`System setting "${key}" is missing, using the default (run db:seed)`);
    }
    const value = row ? (row.value as SettingValue<K>) : SETTING_DEFAULTS[key];
    this.cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
    return value;
  }

  /** Các giá trị hiển thị cho người dùng: câu chữ về chính sách hủy, hạn trả lời yêu cầu, phí host */
  async publicSettings(): Promise<PublicSettings> {
    const [hostFeeBps, requestResponseHours, reviewWindowDays, cancellationPolicies] = await Promise.all([
      this.get('booking.hostFeeBps'),
      this.get('booking.requestResponseHours'),
      this.get('review.windowDays'),
      this.get('cancellation.policies'),
    ]);
    return { hostFeeBps, requestResponseHours, reviewWindowDays, cancellationPolicies };
  }

  /** Các cấu hình admin sửa được, đọc thẳng từ DB (không qua cache), kèm ai sửa lần cuối */
  async adminSettings(): Promise<AdminSettings> {
    const rows = await this.prisma.systemSetting.findMany({
      where: { key: { in: [...EDITABLE_SETTING_KEYS] } },
      include: { updatedBy: { select: { id: true, firstName: true, lastName: true } } },
    });
    const entry = <K extends (typeof EDITABLE_SETTING_KEYS)[number]>(key: K) => {
      const row = rows.find((candidate) => candidate.key === key);
      return {
        value: row ? row.value : SETTING_DEFAULTS[key],
        updatedAt: row?.updatedBy ? row.updatedAt.toISOString() : null,
        updatedBy: row?.updatedBy ?? null,
      } as AdminSettingEntry<AdminSettings[K]['value']>;
    };
    return {
      'booking.hostFeeBps': entry('booking.hostFeeBps'),
      'booking.requestResponseHours': entry('booking.requestResponseHours'),
      'review.windowDays': entry('review.windowDays'),
      'cancellation.policies': entry('cancellation.policies'),
    };
  }

  /** Admin lưu một cấu hình (giá trị đã được kiểm tra bằng updateSettingSchema); ghi nhật ký giá trị cũ và mới */
  async set(adminId: string, input: UpdateSettingInput): Promise<void> {
    const value = input.value as Prisma.InputJsonValue;
    await this.prisma.$transaction(async (tx) => {
      const previous = await tx.systemSetting.findUnique({ where: { key: input.key } });
      await tx.systemSetting.upsert({
        where: { key: input.key },
        create: { key: input.key, value, updatedById: adminId },
        update: { value, updatedById: adminId },
      });
      await writeAudit(tx, {
        actorId: adminId,
        action: 'setting.updated',
        entityType: 'SystemSetting',
        entityId: input.key,
        metadata: {
          from: (previous?.value ?? SETTING_DEFAULTS[input.key]) as Prisma.InputJsonValue,
          to: value,
        },
      });
    });
    this.invalidate(input.key);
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
