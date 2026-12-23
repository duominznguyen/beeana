import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import {
  ErrorCode,
  type AdminListingDetail,
  type AdminListingListItem,
  type AdminListingsQuery,
  type AuditAction,
  type ListingHostDto,
  type ListingNotificationType,
  type ListingStatus,
  type Paginated,
} from '@beeana/shared';
import { AppException } from '../common/errors/app.exception.js';
import type { Prisma, User } from '../generated/prisma/client.js';
import {
  approvedListingData,
  lockHost,
  lockListing,
  type LockedListing,
} from '../listings/listing-locks.js';
import { ListingMapper, listingCoverInclude, listingDetailInclude } from '../listings/listing.mapper.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { UsersService } from '../users/users.service.js';

type Tx = Prisma.TransactionClient;

/** Admin ẩn được listing đã qua duyệt */
const SUSPENDABLE_STATUSES: readonly ListingStatus[] = ['APPROVED', 'PUBLISHED', 'UNLISTED'];

/**
 * Duyệt listing (A3). Duyệt xong, listing công khai ngay nếu host đã xác minh danh tính;
 * nếu chưa thì chờ ở APPROVED và tự công khai khi hồ sơ danh tính được duyệt.
 * Mọi thao tác đều ghi AuditLog và báo cho host (thông báo + email).
 */
@Injectable()
export class AdminListingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mapper: ListingMapper,
    private readonly usersService: UsersService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Hàng chờ duyệt: gửi trước xếp trước. Trạng thái khác: mới cập nhật trước.
   * Cursor là số dòng đã bỏ qua (thứ tự sắp xếp không theo id).
   */
  async list(query: AdminListingsQuery): Promise<Paginated<AdminListingListItem>> {
    if (query.cursor && !/^\d{1,9}$/.test(query.cursor)) {
      throw new AppException(ErrorCode.BAD_REQUEST, 'Invalid cursor');
    }
    const offset = query.cursor ? Number(query.cursor) : 0;
    const where: Prisma.ListingWhereInput = {
      status: query.status,
      ...(query.q && {
        OR: [
          { title: { contains: query.q, mode: 'insensitive' } },
          { province: { contains: query.q, mode: 'insensitive' } },
          { host: { email: { contains: query.q, mode: 'insensitive' } } },
        ],
      }),
    };
    const orderBy: Prisma.ListingOrderByWithRelationInput[] =
      query.status === 'PENDING_REVIEW'
        ? [{ submittedAt: 'asc' }, { id: 'asc' }]
        : [{ updatedAt: 'desc' }, { id: 'desc' }];
    const rows = await this.prisma.listing.findMany({
      where,
      orderBy,
      skip: offset,
      take: query.limit + 1,
      include: { ...listingCoverInclude, host: true },
    });
    const items = rows.slice(0, query.limit);
    return {
      items: items.map((listing) => ({
        id: listing.id,
        status: listing.status,
        title: listing.title,
        coverPhotoUrl: listing.photos[0] ? this.mapper.photoUrl(listing.photos[0].objectKey) : null,
        province: listing.province,
        host: this.toHost(listing.host),
        submittedAt: listing.submittedAt?.toISOString() ?? null,
        updatedAt: listing.updatedAt.toISOString(),
      })),
      nextCursor: rows.length > query.limit ? String(offset + query.limit) : null,
    };
  }

  async detail(id: string): Promise<AdminListingDetail> {
    const [listing, logs] = await Promise.all([
      this.prisma.listing.findUnique({
        where: { id },
        include: { ...listingDetailInclude, host: true },
      }),
      this.prisma.auditLog.findMany({
        where: { entityType: 'Listing', entityId: id },
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: { actor: { select: { id: true, firstName: true, lastName: true } } },
      }),
    ]);
    if (!listing) {
      throw new NotFoundException();
    }
    return {
      ...this.mapper.toDetail(listing),
      host: this.toHost(listing.host),
      history: logs.map((log) => ({
        id: log.id,
        action: log.action,
        actor: log.actor,
        metadata: log.metadata as Record<string, unknown> | null,
        createdAt: log.createdAt.toISOString(),
      })),
    };
  }

  async approve(adminId: string, id: string): Promise<AdminListingDetail> {
    const notifications = await this.prisma.$transaction(async (tx) => {
      const { listing, identityVerified } = await this.lockWithHost(tx, id);
      this.ensureStatus(listing, ['PENDING_REVIEW'], 'approve');
      const now = new Date();
      const updated = await tx.listing.update({
        where: { id },
        data: {
          ...approvedListingData(listing, identityVerified, now),
          approvedAt: now,
          reviewedById: adminId,
          reviewedAt: now,
          moderationReason: null,
        },
      });
      await this.audit(tx, adminId, 'listing.approved', id, { published: identityVerified });
      return this.notifyHost(tx, updated, identityVerified ? 'LISTING_PUBLISHED' : 'LISTING_APPROVED');
    });
    await this.notifications.dispatch(notifications);
    return this.detail(id);
  }

  async reject(adminId: string, id: string, reason: string): Promise<AdminListingDetail> {
    const notifications = await this.prisma.$transaction(async (tx) => {
      const listing = await this.lock(tx, id);
      this.ensureStatus(listing, ['PENDING_REVIEW'], 'reject');
      const now = new Date();
      const updated = await tx.listing.update({
        where: { id },
        data: { status: 'REJECTED', moderationReason: reason, reviewedById: adminId, reviewedAt: now },
      });
      await this.audit(tx, adminId, 'listing.rejected', id, { reason });
      return this.notifyHost(tx, updated, 'LISTING_REJECTED', reason);
    });
    await this.notifications.dispatch(notifications);
    return this.detail(id);
  }

  /** Ẩn listing vi phạm: khách không còn thấy, host không sửa được cho tới khi admin gỡ ẩn */
  async suspend(adminId: string, id: string, reason: string): Promise<AdminListingDetail> {
    const notifications = await this.prisma.$transaction(async (tx) => {
      const listing = await this.lock(tx, id);
      this.ensureStatus(listing, SUSPENDABLE_STATUSES, 'suspend');
      const updated = await tx.listing.update({
        where: { id },
        data: { status: 'SUSPENDED', moderationReason: reason },
      });
      await this.audit(tx, adminId, 'listing.suspended', id, {
        reason,
        previousStatus: listing.status,
      });
      return this.notifyHost(tx, updated, 'LISTING_SUSPENDED', reason);
    });
    await this.notifications.dispatch(notifications);
    return this.detail(id);
  }

  async restore(adminId: string, id: string): Promise<AdminListingDetail> {
    const notifications = await this.prisma.$transaction(async (tx) => {
      const { listing, identityVerified } = await this.lockWithHost(tx, id);
      this.ensureStatus(listing, ['SUSPENDED'], 'restore');
      const updated = await tx.listing.update({
        where: { id },
        data: { ...approvedListingData(listing, identityVerified), moderationReason: null },
      });
      await this.audit(tx, adminId, 'listing.restored', id, { published: identityVerified });
      return this.notifyHost(tx, updated, identityVerified ? 'LISTING_PUBLISHED' : 'LISTING_APPROVED');
    });
    await this.notifications.dispatch(notifications);
    return this.detail(id);
  }

  private async lock(tx: Tx, id: string): Promise<LockedListing> {
    const listing = await lockListing(tx, id);
    if (!listing) {
      throw new NotFoundException();
    }
    return listing;
  }

  /** Khóa host trước rồi mới khóa listing (cùng thứ tự với lúc duyệt danh tính, tránh deadlock) */
  private async lockWithHost(tx: Tx, id: string) {
    const found = await tx.listing.findUnique({ where: { id }, select: { hostId: true } });
    if (!found) {
      throw new NotFoundException();
    }
    const { identityVerified } = await lockHost(tx, found.hostId);
    return { listing: await this.lock(tx, id), identityVerified };
  }

  private ensureStatus(listing: LockedListing, allowed: readonly ListingStatus[], action: string) {
    if (!allowed.includes(listing.status)) {
      throw new AppException(
        ErrorCode.LISTING_STATUS_CONFLICT,
        `Cannot ${action} a listing that is ${listing.status}`,
        HttpStatus.CONFLICT,
      );
    }
  }

  private notifyHost(
    tx: Tx,
    listing: { id: string; hostId: string; title: string | null },
    type: ListingNotificationType,
    reason?: string,
  ) {
    return this.notifications.create(tx, [
      {
        userId: listing.hostId,
        type,
        data: { listingId: listing.id, listingTitle: listing.title ?? '', reason: reason ?? null },
      },
    ]);
  }

  private audit(
    tx: Tx,
    actorId: string,
    action: AuditAction,
    listingId: string,
    metadata: Prisma.InputJsonObject,
  ) {
    return tx.auditLog.create({
      data: { actorId, action, entityType: 'Listing', entityId: listingId, metadata },
    });
  }

  private toHost(user: User): ListingHostDto {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      avatarUrl: this.usersService.avatarUrl(user.avatarKey),
      identityVerified: user.identityVerifiedAt !== null,
    };
  }
}
