import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import {
  ErrorCode,
  reportCanHideContent,
  type AdminReportDetail,
  type AdminReportListItem,
  type AdminReportsQuery,
  type AuditEntityType,
  type ListingStatus,
  type Paginated,
  type ReportTargetPreview,
  type ReportTargetType,
  type ReportUserDto,
} from '@beeana/shared';
import { writeAudit, writeAudits } from '../audit/audit.js';
import { AppException } from '../common/errors/app.exception.js';
import type { Prisma, Report, ReportAction, ReportStatus, User } from '../generated/prisma/client.js';
import { ListingMapper } from '../listings/listing.mapper.js';
import { ConversationsService } from '../messaging/conversations.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ReviewsService } from '../reviews/reviews.service.js';
import { UsersService } from '../users/users.service.js';
import { AdminListingsService } from './admin-listings.service.js';
import { AdminUsersService } from './admin-users.service.js';

type Tx = Prisma.TransactionClient;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Độ dài tên ngắn của đối tượng trong hàng đợi */
const LABEL_LENGTH = 80;
/** Listing ở các trạng thái này mới ẩn được (cùng quy tắc với nút "Ẩn" ở trang listing của admin) */
const SUSPENDABLE_LISTING_STATUSES: readonly ListingStatus[] = ['APPROVED', 'PUBLISHED', 'UNLISTED'];

const actorSelect = { id: true, firstName: true, lastName: true } as const;

type ReportWithReporter = Report & { reporter: User };
type Target = { type: ReportTargetType; id: string };

/** Loại đối tượng trong nhật ký ứng với từng loại báo cáo */
const TARGET_AUDIT_ENTITY: Record<ReportTargetType, AuditEntityType> = {
  LISTING: 'Listing',
  USER: 'User',
  REVIEW: 'Review',
  MESSAGE: 'Message',
};

function shorten(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > LABEL_LENGTH ? `${flat.slice(0, LABEL_LENGTH - 1)}…` : flat;
}

function targetKey(target: Target): string {
  return `${target.type}:${target.id}`;
}

/**
 * Hàng đợi báo cáo vi phạm của admin (A7). Ba cách xử lý: bỏ qua, ẩn nội dung, khóa user.
 * Xử lý một báo cáo là đóng mọi báo cáo đang mở của cùng đối tượng. Ẩn listing và khóa user dùng lại
 * đúng thao tác ở trang listing/user của admin (có thông báo cho host, đăng xuất user); thao tác đó bỏ qua
 * nếu đối tượng đã bị ẩn/khóa, nên bấm lại sau lỗi giữa chừng vẫn an toàn.
 */
@Injectable()
export class AdminReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
    private readonly listingMapper: ListingMapper,
    private readonly adminListings: AdminListingsService,
    private readonly adminUsers: AdminUsersService,
    private readonly reviews: ReviewsService,
    private readonly conversations: ConversationsService,
  ) {}

  /** Hàng đợi đang mở: báo cáo cũ nhất trước. Trạng thái khác: mới nhất trước. Cursor là id (UUID v7). */
  async list(query: AdminReportsQuery): Promise<Paginated<AdminReportListItem>> {
    if (query.cursor && !UUID.test(query.cursor)) {
      throw new AppException(ErrorCode.BAD_REQUEST, 'Invalid cursor');
    }
    const rows = await this.prisma.report.findMany({
      where: { status: query.status, ...(query.targetType && { targetType: query.targetType }) },
      orderBy: { id: query.status === 'OPEN' ? 'asc' : 'desc' },
      take: query.limit + 1,
      ...(query.cursor && { cursor: { id: query.cursor }, skip: 1 }),
      include: { reporter: true },
    });
    const items = rows.slice(0, query.limit);
    const targets = items.map((row) => ({ type: row.targetType, id: row.targetId }));
    const [labels, openCounts] = await Promise.all([this.labels(targets), this.openCounts(targets)]);
    return {
      items: items.map((row) => this.toListItem(row, labels, openCounts)),
      nextCursor: rows.length > query.limit ? items.at(-1)!.id : null,
    };
  }

  async detail(id: string): Promise<AdminReportDetail> {
    const report = await this.prisma.report.findUnique({
      where: { id },
      include: { reporter: true, resolver: { select: actorSelect } },
    });
    if (!report) {
      throw new NotFoundException();
    }
    const target = { type: report.targetType, id: report.targetId };
    const [labels, openCounts, preview, owner, others, logs] = await Promise.all([
      this.labels([target]),
      this.openCounts([target]),
      this.preview(target),
      this.owner(target),
      this.prisma.report.findMany({
        where: { targetType: report.targetType, targetId: report.targetId, id: { not: report.id } },
        orderBy: { id: 'desc' },
        take: 50,
        include: { reporter: { select: actorSelect } },
      }),
      // Nhật ký của báo cáo cùng mọi thao tác trên đối tượng kể từ khi bị báo cáo (hiện lại, mở khóa...)
      this.prisma.auditLog.findMany({
        where: {
          OR: [
            { entityType: 'Report', entityId: report.id },
            {
              entityType: TARGET_AUDIT_ENTITY[report.targetType],
              entityId: report.targetId,
              createdAt: { gte: report.createdAt },
            },
          ],
        },
        orderBy: { id: 'desc' },
        take: 50,
        include: { actor: { select: actorSelect } },
      }),
    ]);
    return {
      ...this.toListItem(report, labels, openCounts),
      resolutionNote: report.resolutionNote,
      resolver: report.resolver,
      target: preview,
      owner: owner ? this.toUser(owner) : null,
      otherReports: others.map((other) => ({
        id: other.id,
        reason: other.reason,
        details: other.details,
        status: other.status,
        createdAt: other.createdAt.toISOString(),
        reporter: other.reporter,
      })),
      history: logs.map((log) => ({
        id: log.id,
        action: log.action,
        actor: log.actor,
        metadata: log.metadata as Record<string, unknown> | null,
        createdAt: log.createdAt.toISOString(),
      })),
    };
  }

  /** Không vi phạm: đóng các báo cáo của đối tượng, không đụng tới nội dung */
  async dismiss(adminId: string, id: string): Promise<AdminReportDetail> {
    const report = await this.openReport(id);
    await this.prisma.$transaction((tx) => this.resolve(tx, adminId, report, 'DISMISSED', null, null));
    return this.detail(id);
  }

  /** Ẩn nội dung bị báo cáo: listing bị ẩn khỏi tìm kiếm, đánh giá và tin nhắn không còn hiện */
  async hideContent(adminId: string, id: string, reason: string): Promise<AdminReportDetail> {
    const report = await this.openReport(id);
    if (!reportCanHideContent(report.targetType)) {
      throw this.unavailable('A user has no content to hide; suspend the user instead');
    }
    let hiddenMessageId: string | null = null;
    if (report.targetType === 'LISTING') {
      await this.suspendListing(adminId, report.targetId, reason);
    }
    await this.prisma.$transaction(async (tx) => {
      if (report.targetType === 'REVIEW') {
        await this.hideReview(tx, adminId, report.targetId, reason);
      } else if (report.targetType === 'MESSAGE') {
        hiddenMessageId = await this.hideMessage(tx, adminId, report.targetId, reason);
      }
      await this.resolve(tx, adminId, report, 'ACTIONED', 'CONTENT_HIDDEN', reason);
    });
    if (hiddenMessageId) {
      await this.conversations.announceUpdated(hiddenMessageId);
    }
    return this.detail(id);
  }

  /** Khóa người chịu trách nhiệm về nội dung (đăng xuất khỏi mọi thiết bị, listing không còn hiện) */
  async suspendOwner(adminId: string, id: string, reason: string): Promise<AdminReportDetail> {
    const report = await this.openReport(id);
    const owner = await this.owner({ type: report.targetType, id: report.targetId });
    if (!owner) {
      throw this.unavailable('Nobody owns this content any more');
    }
    if (owner.role === 'ADMIN') {
      throw this.unavailable('Admins cannot be suspended from a report');
    }
    if (owner.status !== 'SUSPENDED') {
      await this.adminUsers.suspend(adminId, owner.id, reason);
    }
    await this.prisma.$transaction((tx) =>
      this.resolve(tx, adminId, report, 'ACTIONED', 'USER_SUSPENDED', reason),
    );
    return this.detail(id);
  }

  /** Hiện lại một đánh giá đã ẩn (admin ẩn nhầm) */
  async restoreReview(adminId: string, reviewId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const review = await tx.review.findUnique({ where: { id: reviewId } });
      if (!review?.hiddenAt) {
        throw new NotFoundException();
      }
      await tx.review.update({ where: { id: reviewId }, data: { hiddenAt: null } });
      if (review.type === 'GUEST_TO_HOST' && review.publishedAt) {
        await this.reviews.refreshListingRating(tx, review.listingId);
      }
      await writeAudit(tx, {
        actorId: adminId,
        action: 'review.restored',
        entityType: 'Review',
        entityId: reviewId,
      });
    });
  }

  /** Hiện lại một tin nhắn đã ẩn */
  async restoreMessage(adminId: string, messageId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.message.updateMany({
        where: { id: messageId, hiddenAt: { not: null } },
        data: { hiddenAt: null },
      });
      if (count === 0) {
        throw new NotFoundException();
      }
      await writeAudit(tx, {
        actorId: adminId,
        action: 'message.restored',
        entityType: 'Message',
        entityId: messageId,
      });
    });
    await this.conversations.announceUpdated(messageId);
  }

  private async openReport(id: string): Promise<Report> {
    const report = await this.prisma.report.findUnique({ where: { id } });
    if (!report) {
      throw new NotFoundException();
    }
    if (report.status !== 'OPEN') {
      throw this.alreadyResolved();
    }
    return report;
  }

  /** Đóng mọi báo cáo đang mở của cùng đối tượng; báo cáo này đã được người khác xử lý thì 409 */
  private async resolve(
    tx: Tx,
    adminId: string,
    report: Report,
    status: Exclude<ReportStatus, 'OPEN'>,
    action: ReportAction | null,
    note: string | null,
  ): Promise<void> {
    const open = await tx.report.findMany({
      where: { targetType: report.targetType, targetId: report.targetId, status: 'OPEN' },
      select: { id: true },
    });
    const ids = open.map((row) => row.id);
    if (!ids.includes(report.id)) {
      throw this.alreadyResolved();
    }
    const { count } = await tx.report.updateMany({
      where: { id: { in: ids }, status: 'OPEN' },
      data: { status, action, resolvedById: adminId, resolvedAt: new Date(), resolutionNote: note },
    });
    if (count !== ids.length) {
      throw this.alreadyResolved();
    }
    const auditAction =
      status === 'DISMISSED'
        ? 'report.dismissed'
        : action === 'CONTENT_HIDDEN'
          ? 'report.content_hidden'
          : 'report.user_suspended';
    await writeAudits(
      tx,
      ids.map((reportId) => ({
        actorId: adminId,
        action: auditAction,
        entityType: 'Report' as const,
        entityId: reportId,
        metadata: { targetType: report.targetType, targetId: report.targetId, ...(note && { reason: note }) },
      })),
    );
  }

  private async suspendListing(adminId: string, listingId: string, reason: string): Promise<void> {
    const listing = await this.prisma.listing.findUnique({
      where: { id: listingId },
      select: { status: true },
    });
    if (!listing) {
      throw this.unavailable('The listing no longer exists');
    }
    if (listing.status === 'SUSPENDED') {
      return;
    }
    if (!SUSPENDABLE_LISTING_STATUSES.includes(listing.status)) {
      throw this.unavailable(`Cannot hide a listing that is ${listing.status}`);
    }
    await this.adminListings.suspend(adminId, listingId, reason);
  }

  private async hideReview(tx: Tx, adminId: string, reviewId: string, reason: string): Promise<void> {
    const review = await tx.review.findUnique({ where: { id: reviewId } });
    if (!review) {
      throw this.unavailable('The review no longer exists');
    }
    if (review.hiddenAt) {
      return;
    }
    await tx.review.update({ where: { id: reviewId }, data: { hiddenAt: new Date() } });
    if (review.type === 'GUEST_TO_HOST' && review.publishedAt) {
      await this.reviews.refreshListingRating(tx, review.listingId);
    }
    await writeAudit(tx, {
      actorId: adminId,
      action: 'review.hidden',
      entityType: 'Review',
      entityId: reviewId,
      metadata: { reason },
    });
  }

  /** Trả id tin vừa ẩn (để báo realtime sau khi commit), null nếu tin đã bị ẩn từ trước */
  private async hideMessage(
    tx: Tx,
    adminId: string,
    messageId: string,
    reason: string,
  ): Promise<string | null> {
    const message = await tx.message.findUnique({ where: { id: messageId }, select: { hiddenAt: true } });
    if (!message) {
      throw this.unavailable('The message no longer exists');
    }
    if (message.hiddenAt) {
      return null;
    }
    await tx.message.update({ where: { id: messageId }, data: { hiddenAt: new Date() } });
    await writeAudit(tx, {
      actorId: adminId,
      action: 'message.hidden',
      entityType: 'Message',
      entityId: messageId,
      metadata: { reason },
    });
    return messageId;
  }

  /** Người chịu trách nhiệm về nội dung: host của listing, tác giả đánh giá, người gửi tin, hoặc chính user */
  private async owner(target: Target): Promise<User | null> {
    switch (target.type) {
      case 'LISTING':
        return (
          (await this.prisma.listing.findUnique({ where: { id: target.id }, select: { host: true } }))
            ?.host ?? null
        );
      case 'USER':
        return this.prisma.user.findUnique({ where: { id: target.id } });
      case 'REVIEW':
        return (
          (await this.prisma.review.findUnique({ where: { id: target.id }, select: { author: true } }))
            ?.author ?? null
        );
      case 'MESSAGE':
        return (
          (await this.prisma.message.findUnique({ where: { id: target.id }, select: { sender: true } }))
            ?.sender ?? null
        );
    }
  }

  private async preview(target: Target): Promise<ReportTargetPreview> {
    switch (target.type) {
      case 'LISTING': {
        const listing = await this.prisma.listing.findUnique({
          where: { id: target.id },
          select: {
            id: true,
            title: true,
            status: true,
            photos: { orderBy: { position: 'asc' }, take: 1, select: { objectKey: true } },
          },
        });
        return {
          type: 'LISTING',
          listing: listing && {
            id: listing.id,
            title: listing.title,
            status: listing.status,
            coverUrl: listing.photos[0] ? this.listingMapper.photoUrl(listing.photos[0].objectKey) : null,
          },
        };
      }
      case 'USER': {
        const user = await this.prisma.user.findUnique({ where: { id: target.id } });
        return { type: 'USER', user: user && this.toUser(user) };
      }
      case 'REVIEW': {
        const review = await this.prisma.review.findUnique({
          where: { id: target.id },
          include: { author: true, listing: { select: { id: true, title: true } } },
        });
        return {
          type: 'REVIEW',
          review: review && {
            id: review.id,
            overallRating: review.overallRating,
            comment: review.comment,
            publishedAt: review.publishedAt?.toISOString() ?? null,
            hiddenAt: review.hiddenAt?.toISOString() ?? null,
            listing: review.listing,
            author: this.toUser(review.author),
          },
        };
      }
      case 'MESSAGE': {
        const message = await this.prisma.message.findUnique({
          where: { id: target.id },
          include: {
            sender: true,
            conversation: { select: { listing: { select: { id: true, title: true } } } },
          },
        });
        return {
          type: 'MESSAGE',
          message: message && {
            id: message.id,
            body: message.body,
            createdAt: message.createdAt.toISOString(),
            hiddenAt: message.hiddenAt?.toISOString() ?? null,
            listing: message.conversation.listing,
            sender: message.sender && this.toUser(message.sender),
          },
        };
      }
    }
  }

  /** Tên ngắn của từng đối tượng trong trang hàng đợi; đối tượng không còn thì không có */
  private async labels(targets: Target[]): Promise<Map<string, string>> {
    const idsOf = (type: ReportTargetType) => [
      ...new Set(targets.filter((target) => target.type === type).map((target) => target.id)),
    ];
    const [listings, users, reviews, messages] = await Promise.all([
      this.prisma.listing.findMany({
        where: { id: { in: idsOf('LISTING') } },
        select: { id: true, title: true },
      }),
      this.prisma.user.findMany({
        where: { id: { in: idsOf('USER') } },
        select: { id: true, firstName: true, lastName: true },
      }),
      this.prisma.review.findMany({
        where: { id: { in: idsOf('REVIEW') } },
        select: { id: true, comment: true },
      }),
      this.prisma.message.findMany({
        where: { id: { in: idsOf('MESSAGE') } },
        select: { id: true, body: true },
      }),
    ]);
    const labels = new Map<string, string>();
    listings.forEach((row) => labels.set(`LISTING:${row.id}`, shorten(row.title ?? '')));
    users.forEach((row) => labels.set(`USER:${row.id}`, `${row.lastName} ${row.firstName}`.trim()));
    reviews.forEach((row) => labels.set(`REVIEW:${row.id}`, shorten(row.comment)));
    messages.forEach((row) => labels.set(`MESSAGE:${row.id}`, shorten(row.body)));
    return labels;
  }

  private async openCounts(targets: Target[]): Promise<Map<string, number>> {
    if (targets.length === 0) {
      return new Map();
    }
    const groups = await this.prisma.report.groupBy({
      by: ['targetType', 'targetId'],
      where: {
        status: 'OPEN',
        OR: targets.map((target) => ({ targetType: target.type, targetId: target.id })),
      },
      _count: { _all: true },
    });
    return new Map(groups.map((group) => [`${group.targetType}:${group.targetId}`, group._count._all]));
  }

  private toListItem(
    row: ReportWithReporter,
    labels: Map<string, string>,
    openCounts: Map<string, number>,
  ): AdminReportListItem {
    const key = targetKey({ type: row.targetType, id: row.targetId });
    return {
      id: row.id,
      targetType: row.targetType,
      targetId: row.targetId,
      reason: row.reason,
      details: row.details,
      status: row.status,
      action: row.action,
      reporter: this.toUser(row.reporter),
      targetLabel: labels.get(key) ?? null,
      openReportsOnTarget: openCounts.get(key) ?? 0,
      createdAt: row.createdAt.toISOString(),
      resolvedAt: row.resolvedAt?.toISOString() ?? null,
    };
  }

  private toUser(user: User): ReportUserDto {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      avatarUrl: this.usersService.avatarUrl(user.avatarKey),
      role: user.role,
      status: user.status,
    };
  }

  private alreadyResolved() {
    return new AppException(
      ErrorCode.REPORT_ALREADY_RESOLVED,
      'This report has already been resolved',
      HttpStatus.CONFLICT,
    );
  }

  private unavailable(detail: string) {
    return new AppException(ErrorCode.REPORT_ACTION_UNAVAILABLE, detail, HttpStatus.CONFLICT);
  }
}
