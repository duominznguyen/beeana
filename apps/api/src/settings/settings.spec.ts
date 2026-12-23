import { cancellationPoliciesSchema, cancellationRuleSchema, updateSettingSchema } from '@beeana/shared';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { SETTING_DEFAULTS } from './setting-defaults.js';
import { SettingsService } from './settings.service.js';

function issues(result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) {
  return (result.error?.issues ?? []).map((issue) => `${issue.path.join('.')}: ${issue.message}`);
}

describe('cancellation rule schema', () => {
  it('accepts the default policies', () => {
    expect(cancellationPoliciesSchema.safeParse(SETTING_DEFAULTS['cancellation.policies']).success).toBe(
      true,
    );
  });

  it('needs tiers from the farthest to check-in, ending at check-in', () => {
    const rule = {
      tiers: [
        { minHoursBeforeCheckIn: 48, refundPercent: 100 },
        { minHoursBeforeCheckIn: 48, refundPercent: 50 },
        { minHoursBeforeCheckIn: 12, refundPercent: 0 },
      ],
    };
    expect(issues(cancellationRuleSchema.safeParse(rule))).toEqual([
      'tiers.0.minHoursBeforeCheckIn: cancellationTierOrder',
      'tiers.2.minHoursBeforeCheckIn: cancellationLastTier',
    ]);
  });

  it('bounds percents, tier count and the grace period', () => {
    const tier = (minHoursBeforeCheckIn: number) => ({ minHoursBeforeCheckIn, refundPercent: 50 });
    expect(
      issues(cancellationRuleSchema.safeParse({ tiers: [{ minHoursBeforeCheckIn: 0, refundPercent: 101 }] })),
    ).toEqual(['tiers.0.refundPercent: outOfRange']);
    expect(
      cancellationRuleSchema.safeParse({
        tiers: [tier(500), tier(400), tier(300), tier(200), tier(100), tier(0)],
      }).success,
    ).toBe(false);
    expect(cancellationRuleSchema.safeParse({ tiers: [] }).success).toBe(false);
    expect(
      issues(
        cancellationRuleSchema.safeParse({
          gracePeriod: { hoursAfterBooking: 0, minDaysBeforeCheckIn: 14 },
          tiers: [tier(0)],
        }),
      ),
    ).toEqual(['gracePeriod.hoursAfterBooking: outOfRange']);
  });

  it('only accepts the editable keys, each with its own range', () => {
    expect(updateSettingSchema.safeParse({ key: 'booking.hostFeeBps', value: 1500 }).success).toBe(true);
    expect(updateSettingSchema.safeParse({ key: 'booking.hostFeeBps', value: 15.5 }).success).toBe(false);
    expect(updateSettingSchema.safeParse({ key: 'booking.requestResponseHours', value: 73 }).success).toBe(
      false,
    );
    expect(updateSettingSchema.safeParse({ key: 'review.windowDays', value: 0 }).success).toBe(false);
    expect(updateSettingSchema.safeParse({ key: 'booking.paymentWindowMinutes', value: 15 }).success).toBe(
      false,
    );
  });
});

describe('SettingsService', () => {
  function fakePrisma() {
    const rows = new Map<string, unknown>([['review.windowDays', 14]]);
    const systemSetting = {
      findUnique: vi.fn(({ where }: { where: { key: string } }) =>
        Promise.resolve(rows.has(where.key) ? { key: where.key, value: rows.get(where.key) } : null),
      ),
      upsert: vi.fn(({ where, update }: { where: { key: string }; update: { value: unknown } }) => {
        rows.set(where.key, update.value);
        return Promise.resolve();
      }),
    };
    const auditLog = { create: vi.fn(() => Promise.resolve()) };
    const tx = { systemSetting, auditLog };
    const prisma = {
      systemSetting,
      auditLog,
      $transaction: (run: (client: typeof tx) => Promise<unknown>) => run(tx),
    };
    return { prisma: prisma as unknown as PrismaService, systemSetting, auditLog };
  }

  it('uses a saved value right away instead of the cached one', async () => {
    const { prisma, systemSetting, auditLog } = fakePrisma();
    const settings = new SettingsService(prisma);
    expect(await settings.get('review.windowDays')).toBe(14);
    expect(await settings.get('review.windowDays')).toBe(14);
    expect(systemSetting.findUnique).toHaveBeenCalledTimes(1);

    await settings.set('admin-id', { key: 'review.windowDays', value: 21 });
    expect(await settings.get('review.windowDays')).toBe(21);
    expect(auditLog.create).toHaveBeenCalledWith({
      data: {
        actorId: 'admin-id',
        action: 'setting.updated',
        entityType: 'SystemSetting',
        entityId: 'review.windowDays',
        metadata: { from: 14, to: 21 },
      },
    });
  });
});
