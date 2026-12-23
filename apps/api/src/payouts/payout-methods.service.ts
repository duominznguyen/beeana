import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import {
  ErrorCode,
  PAYOUT_METHOD_LIMIT,
  type AuditAction,
  type PayoutMethodDto,
  type PayoutMethodInput,
} from '@beeana/shared';
import { AppException } from '../common/errors/app.exception.js';
import type { PayoutMethod, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PayoutsService } from './payouts.service.js';

type Tx = Prisma.TransactionClient;

/**
 * Phương thức nhận tiền của host (tài khoản ngân hàng, giả lập): chỉ lưu tên ngân hàng, chủ tài khoản và
 * 4 số cuối. Phương thức đầu tiên là mặc định; luôn có đúng một mặc định khi còn phương thức nào.
 * Mọi thao tác khóa dòng User để hai request cùng lúc không làm lệch phương thức mặc định.
 */
@Injectable()
export class PayoutMethodsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payouts: PayoutsService,
  ) {}

  async list(userId: string): Promise<PayoutMethodDto[]> {
    const rows = await this.prisma.payoutMethod.findMany({
      where: { userId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
    });
    return rows.map((row) => this.toDto(row));
  }

  async create(userId: string, input: PayoutMethodInput, now = new Date()): Promise<PayoutMethodDto> {
    const method = await this.prisma.$transaction(async (tx) => {
      await this.lockUser(tx, userId);
      const count = await tx.payoutMethod.count({ where: { userId } });
      if (count >= PAYOUT_METHOD_LIMIT) {
        throw new AppException(
          ErrorCode.PAYOUT_METHOD_LIMIT,
          `At most ${PAYOUT_METHOD_LIMIT} payout methods`,
          HttpStatus.CONFLICT,
        );
      }
      const created = await tx.payoutMethod.create({
        data: {
          userId,
          bankName: input.bankName,
          accountHolderName: input.accountHolderName,
          accountNumberLast4: input.accountNumber.slice(-4),
          isDefault: count === 0,
        },
      });
      await this.audit(tx, userId, 'payoutMethod.created', created);
      return created;
    });
    if (method.isDefault) {
      // Phương thức đầu tiên: chi ngay các khoản đang giữ
      await this.payouts.payScheduled(now, userId);
    }
    return this.toDto(method);
  }

  async setDefault(userId: string, id: string): Promise<PayoutMethodDto[]> {
    await this.prisma.$transaction(async (tx) => {
      await this.lockUser(tx, userId);
      const method = await this.find(tx, userId, id);
      if (!method.isDefault) {
        // Bỏ mặc định cũ trước: chỉ được có một mặc định (partial unique index)
        await tx.payoutMethod.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } });
        await tx.payoutMethod.update({ where: { id }, data: { isDefault: true } });
        await this.audit(tx, userId, 'payoutMethod.defaultChanged', method);
      }
    });
    return this.list(userId);
  }

  async remove(userId: string, id: string): Promise<PayoutMethodDto[]> {
    await this.prisma.$transaction(async (tx) => {
      await this.lockUser(tx, userId);
      const method = await this.find(tx, userId, id);
      await tx.payoutMethod.delete({ where: { id } });
      if (method.isDefault) {
        const next = await tx.payoutMethod.findFirst({
          where: { userId },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        });
        if (next) {
          await tx.payoutMethod.update({ where: { id: next.id }, data: { isDefault: true } });
        }
      }
      await this.audit(tx, userId, 'payoutMethod.deleted', method);
    });
    return this.list(userId);
  }

  private async lockUser(tx: Tx, userId: string): Promise<void> {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId}::uuid FOR UPDATE`;
  }

  private async find(tx: Tx, userId: string, id: string): Promise<PayoutMethod> {
    const method = await tx.payoutMethod.findFirst({ where: { id, userId } });
    if (!method) {
      throw new NotFoundException();
    }
    return method;
  }

  private audit(tx: Tx, userId: string, action: AuditAction, method: PayoutMethod) {
    return tx.auditLog.create({
      data: {
        actorId: userId,
        action,
        entityType: 'PayoutMethod',
        entityId: method.id,
        metadata: { bankName: method.bankName, accountLast4: method.accountNumberLast4 },
      },
    });
  }

  private toDto(row: PayoutMethod): PayoutMethodDto {
    return {
      id: row.id,
      bankName: row.bankName,
      accountHolderName: row.accountHolderName,
      accountLast4: row.accountNumberLast4,
      isDefault: row.isDefault,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
