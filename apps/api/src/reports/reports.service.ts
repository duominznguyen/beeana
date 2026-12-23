import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { ErrorCode, type CreateReportInput, type CreatedReport, type ReportTargetType } from '@beeana/shared';
import { AppException } from '../common/errors/app.exception.js';
import { isUniqueViolation } from '../common/errors/prisma-errors.js';
import { PUBLIC_LISTING_WHERE } from '../listings/public-listing.mapper.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PUBLIC_REVIEW_WHERE } from '../reviews/review-visibility.js';

/**
 * Người dùng báo cáo vi phạm (C7): listing, người dùng khác, đánh giá hoặc tin nhắn, kèm lý do.
 * Chỉ báo cáo được thứ mình đang thấy; không báo cáo chính mình hay nội dung của mình.
 * Báo cáo vào hàng đợi của admin (A7).
 */
@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(reporterId: string, input: CreateReportInput): Promise<CreatedReport> {
    const ownerId = await this.visibleTargetOwner(reporterId, input.targetType, input.targetId);
    if (ownerId === reporterId) {
      throw new AppException(
        ErrorCode.REPORT_OWN_CONTENT,
        'You cannot report yourself or your own content',
        HttpStatus.BAD_REQUEST,
      );
    }
    try {
      const report = await this.prisma.report.create({
        data: {
          reporterId,
          targetType: input.targetType,
          targetId: input.targetId,
          reason: input.reason,
          details: input.details || null,
        },
      });
      return { id: report.id };
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppException(
          ErrorCode.REPORT_ALREADY_OPEN,
          'You already reported this and it is waiting for review',
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }
  }

  /** Chủ của đối tượng mà người báo cáo đang thấy được; không thấy thì 404 */
  private async visibleTargetOwner(
    reporterId: string,
    type: ReportTargetType,
    id: string,
  ): Promise<string | null> {
    switch (type) {
      case 'LISTING': {
        const listing = await this.prisma.listing.findFirst({
          where: { id, ...PUBLIC_LISTING_WHERE },
          select: { hostId: true },
        });
        return listing ? listing.hostId : this.notFound();
      }
      case 'USER': {
        const user = await this.prisma.user.findFirst({
          where: { id, status: 'ACTIVE' },
          select: { id: true },
        });
        return user ? user.id : this.notFound();
      }
      case 'REVIEW': {
        const review = await this.prisma.review.findFirst({
          where: { id, ...PUBLIC_REVIEW_WHERE },
          select: { authorId: true },
        });
        return review ? review.authorId : this.notFound();
      }
      case 'MESSAGE': {
        // Chỉ người trong hội thoại thấy tin nhắn
        const message = await this.prisma.message.findFirst({
          where: {
            id,
            type: 'USER',
            hiddenAt: null,
            conversation: { OR: [{ guestId: reporterId }, { hostId: reporterId }] },
          },
          select: { senderId: true },
        });
        return message ? message.senderId : this.notFound();
      }
    }
  }

  private notFound(): never {
    throw new NotFoundException();
  }
}
