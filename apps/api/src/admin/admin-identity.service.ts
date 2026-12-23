import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { Storage } from '@nestjs/storage';
import {
  ErrorCode,
  resumeStaySchema,
  type AdminIdentityDetail,
  type AdminIdentityListItem,
  type AdminIdentityQuery,
  type AuditAction,
  type IdentityNotificationData,
  type Paginated,
} from '@beeana/shared';
import { AppException } from '../common/errors/app.exception.js';
import type { IdentityVerification, Prisma, User } from '../generated/prisma/client.js';
import { lockHost } from '../listings/listing-locks.js';
import { PUBLIC_LISTING_WHERE } from '../listings/public-listing.mapper.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PRIVATE_DISK } from '../storage/storage.config.js';
import { UsersService } from '../users/users.service.js';

type Tx = Prisma.TransactionClient;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Thời hạn của URL xem ảnh giấy tờ */
const IMAGE_URL_TTL_MS = 5 * 60 * 1000;

/**
 * Duyệt hồ sơ xác minh danh tính (A8). Ảnh giấy tờ chỉ xem được qua URL ký 5 phút, và mỗi lần
 * admin mở hồ sơ đều ghi AuditLog "identity.document.viewed" kèm IP.
 */
@Injectable()
export class AdminIdentityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: Storage,
    private readonly usersService: UsersService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Hàng chờ duyệt: gửi trước xếp trước. Trạng thái khác: mới nhất trước. Cursor là id (UUID v7). */
  async list(query: AdminIdentityQuery): Promise<Paginated<AdminIdentityListItem>> {
    if (query.cursor && !UUID.test(query.cursor)) {
      throw new AppException(ErrorCode.BAD_REQUEST, 'Invalid cursor');
    }
    const rows = await this.prisma.identityVerification.findMany({
      where: { status: query.status },
      orderBy: { id: query.status === 'PENDING' ? 'asc' : 'desc' },
      take: query.limit + 1,
      ...(query.cursor && { cursor: { id: query.cursor }, skip: 1 }),
      include: { user: true },
    });
    const items = rows.slice(0, query.limit);
    return {
      items: items.map((row) => this.toListItem(row)),
      nextCursor: rows.length > query.limit ? items.at(-1)!.id : null,
    };
  }

  async detail(adminId: string, id: string, ipAddress: string | null): Promise<AdminIdentityDetail> {
    const verification = await this.prisma.identityVerification.findUnique({
      where: { id },
      include: {
        user: true,
        reviewer: { select: { id: true, firstName: true, lastName: true } },
      },
    });
    if (!verification) {
      throw new NotFoundException();
    }

    // Ghi log trước khi cấp URL: không có log thì không xem được ảnh
    await this.prisma.auditLog.create({
      data: {
        actorId: adminId,
        action: 'identity.document.viewed' satisfies AuditAction,
        entityType: 'IdentityVerification',
        entityId: id,
        metadata: { userId: verification.userId },
        ipAddress,
      },
    });

    const disk = this.storage.disk(PRIVATE_DISK);
    const expiresAt = new Date(Date.now() + IMAGE_URL_TTL_MS);
    const sign = (key: string) =>
      disk.signedUrl(key, { expiresIn: IMAGE_URL_TTL_MS, disposition: 'inline' });
    const [front, back, selfie, others] = await Promise.all([
      sign(verification.frontImageKey),
      verification.backImageKey ? sign(verification.backImageKey) : null,
      sign(verification.selfieImageKey),
      this.prisma.identityVerification.findMany({
        where: { userId: verification.userId, id: { not: id } },
        orderBy: { createdAt: 'desc' },
        select: { id: true, status: true, createdAt: true, rejectionReason: true },
      }),
    ]);

    return {
      ...this.toListItem(verification),
      legalFullName: verification.legalFullName,
      dateOfBirth: verification.dateOfBirth.toISOString().slice(0, 10),
      rejectionReason: verification.rejectionReason,
      reviewer: verification.reviewer,
      images: { front, back, selfie },
      imagesExpireAt: expiresAt.toISOString(),
      otherSubmissions: others.map((other) => ({
        id: other.id,
        status: other.status,
        submittedAt: other.createdAt.toISOString(),
        rejectionReason: other.rejectionReason,
      })),
    };
  }

  /**
   * Duyệt hồ sơ: đánh dấu user đã xác minh và công khai luôn các listing đã duyệt đang chờ
   * (APPROVED), trong cùng một transaction. Thông báo cho user kèm link quay lại trang đặt dở
   * (nếu gửi hồ sơ từ trang đặt phòng) hoặc số listing vừa được công khai.
   */
  async approve(adminId: string, id: string, ipAddress: string | null): Promise<AdminIdentityListItem> {
    const notifications = await this.prisma.$transaction(async (tx) => {
      const verification = await this.lockPending(tx, id, 'approve');
      const now = new Date();
      await tx.identityVerification.update({
        where: { id },
        data: { status: 'VERIFIED', reviewedById: adminId, reviewedAt: now, rejectionReason: null },
      });
      await tx.user.update({
        where: { id: verification.userId },
        data: { identityVerifiedAt: now },
      });
      const published = await tx.$queryRaw<{ id: string }[]>`
        UPDATE "Listing"
        SET "status" = 'PUBLISHED', "publishedAt" = COALESCE("publishedAt", ${now}), "updatedAt" = ${now}
        WHERE "hostId" = ${verification.userId}::uuid AND "status" = 'APPROVED'
        RETURNING "id"`;
      await tx.auditLog.create({
        data: {
          actorId: adminId,
          action: 'identity.approved' satisfies AuditAction,
          entityType: 'IdentityVerification',
          entityId: id,
          metadata: {
            userId: verification.userId,
            publishedListingIds: published.map((listing) => listing.id),
          },
          ipAddress,
        },
      });
      if (published.length > 0) {
        await tx.auditLog.createMany({
          data: published.map((listing) => ({
            actorId: adminId,
            action: 'listing.published' satisfies AuditAction,
            entityType: 'Listing',
            entityId: listing.id,
            metadata: { trigger: 'identity_verified' },
          })),
        });
      }
      return this.notifications.create(tx, [
        {
          userId: verification.userId,
          type: 'IDENTITY_VERIFIED',
          data: {
            resume: await this.resumeData(tx, verification.resumeStay),
            publishedListings: published.length,
          },
        },
      ]);
    });
    await this.notifications.dispatch(notifications);
    return this.summary(id);
  }

  async reject(
    adminId: string,
    id: string,
    reason: string,
    ipAddress: string | null,
  ): Promise<AdminIdentityListItem> {
    const notifications = await this.prisma.$transaction(async (tx) => {
      const verification = await this.lockPending(tx, id, 'reject');
      await tx.identityVerification.update({
        where: { id },
        data: {
          status: 'REJECTED',
          rejectionReason: reason,
          reviewedById: adminId,
          reviewedAt: new Date(),
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: adminId,
          action: 'identity.rejected' satisfies AuditAction,
          entityType: 'IdentityVerification',
          entityId: id,
          metadata: { userId: verification.userId, reason },
          ipAddress,
        },
      });
      return this.notifications.create(tx, [
        {
          userId: verification.userId,
          type: 'IDENTITY_REJECTED',
          data: { reason, resume: await this.resumeData(tx, verification.resumeStay) },
        },
      ]);
    });
    await this.notifications.dispatch(notifications);
    return this.summary(id);
  }

  /** Kỳ ở đang đặt dở lưu cùng hồ sơ; bỏ qua nếu dữ liệu hỏng hoặc chỗ ở không còn công khai */
  private async resumeData(tx: Tx, stored: unknown): Promise<IdentityNotificationData['resume']> {
    const parsed = resumeStaySchema.safeParse(stored);
    if (!parsed.success) {
      return null;
    }
    const listing = await tx.listing.findFirst({
      where: { id: parsed.data.listingId, ...PUBLIC_LISTING_WHERE },
      select: { title: true },
    });
    return listing ? { ...parsed.data, listingTitle: listing.title ?? '' } : null;
  }

  /** Trả về sau khi duyệt/từ chối. Không dùng detail(): detail cấp URL ảnh và ghi log đã xem. */
  private async summary(id: string): Promise<AdminIdentityListItem> {
    const row = await this.prisma.identityVerification.findUniqueOrThrow({
      where: { id },
      include: { user: true },
    });
    return this.toListItem(row);
  }

  /** Khóa user (cùng thứ tự với lúc duyệt listing) rồi khóa hồ sơ; hồ sơ phải còn chờ duyệt */
  private async lockPending(tx: Tx, id: string, action: string) {
    const found = await tx.identityVerification.findUnique({
      where: { id },
      select: { userId: true, resumeStay: true },
    });
    if (!found) {
      throw new NotFoundException();
    }
    await lockHost(tx, found.userId);
    const [row] = await tx.$queryRaw<{ status: string }[]>`
      SELECT "status" FROM "IdentityVerification" WHERE "id" = ${id}::uuid FOR UPDATE`;
    if (row?.status !== 'PENDING') {
      throw new AppException(
        ErrorCode.IDENTITY_STATUS_CONFLICT,
        `Cannot ${action} a verification that is ${row?.status ?? 'missing'}`,
        HttpStatus.CONFLICT,
      );
    }
    return found;
  }

  private toListItem(row: IdentityVerification & { user: User }): AdminIdentityListItem {
    return {
      id: row.id,
      status: row.status,
      documentType: row.documentType,
      user: {
        id: row.user.id,
        email: row.user.email,
        firstName: row.user.firstName,
        lastName: row.user.lastName,
        avatarUrl: this.usersService.avatarUrl(row.user.avatarKey),
      },
      submittedAt: row.createdAt.toISOString(),
      reviewedAt: row.reviewedAt?.toISOString() ?? null,
    };
  }
}
