import { Injectable, NotFoundException } from '@nestjs/common';
import { Storage } from '@nestjs/storage';
import {
  AVATAR_CONTENT_TYPES,
  AVATAR_MAX_BYTES,
  ErrorCode,
  RESPONSE_STATS_DAYS,
  type AvatarUploadRequest,
  type AvatarUploadTicket,
  type CurrentUser,
  type HostingSummary,
  type UpdateProfileInput,
  type UserProfile,
} from '@beeana/shared';
import { randomUUID } from 'node:crypto';
import { AppException } from '../common/errors/app.exception.js';
import { hostResponseStats } from '../hosting/host-response-stats.js';
import { PUBLIC_LISTING_WHERE } from '../listings/public-listing.mapper.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PUBLIC_REVIEW_WHERE } from '../reviews/review-visibility.js';
import { PUBLIC_DISK } from '../storage/storage.config.js';

const DAY_MS = 86_400_000;

const AVATAR_EXTENSIONS: Record<(typeof AVATAR_CONTENT_TYPES)[number], string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: Storage,
  ) {}

  async getCurrentUser(id: string): Promise<CurrentUser> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { authAccounts: { select: { provider: true } } },
    });
    if (!user) {
      throw new NotFoundException();
    }
    return {
      id: user.id,
      email: user.email,
      emailVerified: user.emailVerifiedAt !== null,
      firstName: user.firstName,
      lastName: user.lastName,
      bio: user.bio,
      avatarUrl: this.avatarUrl(user.avatarKey),
      role: user.role,
      identityVerified: user.identityVerifiedAt !== null,
      isSuperhost: user.isSuperhost,
      hasPassword: user.passwordHash !== null,
      googleLinked: user.authAccounts.some((account) => account.provider === 'GOOGLE'),
      createdAt: user.createdAt.toISOString(),
    };
  }

  /**
   * Hồ sơ công khai (C2): kèm số liệu làm host (chỗ ở đang đăng, điểm từ khách, phản hồi 30 ngày) và số
   * đánh giá nhận được khi làm khách. User không tồn tại hoặc bị khóa thì 404.
   */
  async getPublicProfile(id: string, now = new Date()): Promise<UserProfile> {
    const user = await this.prisma.user.findFirst({ where: { id, status: 'ACTIVE' } });
    if (!user) {
      throw new NotFoundException();
    }
    const published = { subjectId: id, ...PUBLIC_REVIEW_WHERE } as const;
    const [listingCount, hostReviews, guestReviewCount] = await Promise.all([
      this.prisma.listing.count({ where: { hostId: id, ...PUBLIC_LISTING_WHERE } }),
      this.prisma.review.aggregate({
        where: { ...published, type: 'GUEST_TO_HOST' },
        _avg: { overallRating: true },
        _count: { _all: true },
      }),
      this.prisma.review.count({ where: { ...published, type: 'HOST_TO_GUEST' } }),
    ]);
    const reviewCount = hostReviews._count._all;
    let hosting: HostingSummary | null = null;
    if (listingCount > 0 || reviewCount > 0) {
      const average = hostReviews._avg.overallRating;
      hosting = {
        listingCount,
        ratingAvg: average === null ? null : Math.round(average * 100) / 100,
        reviewCount,
        ...(await hostResponseStats(
          this.prisma,
          id,
          new Date(now.getTime() - RESPONSE_STATS_DAYS * DAY_MS),
          now,
        )),
      };
    }
    return {
      id: user.id,
      firstName: user.firstName,
      bio: user.bio,
      avatarUrl: this.avatarUrl(user.avatarKey),
      identityVerified: user.identityVerifiedAt !== null,
      isSuperhost: user.isSuperhost,
      joinedAt: user.createdAt.toISOString(),
      hosting,
      guestReviewCount,
    };
  }

  async updateProfile(id: string, input: UpdateProfileInput): Promise<CurrentUser> {
    await this.prisma.user.update({
      where: { id },
      data: {
        firstName: input.firstName,
        lastName: input.lastName,
        bio: input.bio === '' ? null : input.bio,
      },
    });
    return this.getCurrentUser(id);
  }

  /**
   * URL ký sẵn để trình duyệt PUT ảnh thẳng lên MinIO. Chữ ký khóa cứng Content-Type và
   * kích thước, nên không upload được file khác với file đã khai báo.
   */
  async createAvatarUpload(userId: string, input: AvatarUploadRequest): Promise<AvatarUploadTicket> {
    const key = `avatars/${userId}/${randomUUID()}.${AVATAR_EXTENSIONS[input.contentType]}`;
    const upload = await this.storage.disk(PUBLIC_DISK).signedUpload(key, {
      contentType: input.contentType,
      contentLength: input.size,
      expiresIn: '10m',
    });
    return {
      key,
      url: upload.url,
      method: upload.method,
      headers: upload.headers,
      expiresAt: upload.expiresAt.toISOString(),
    };
  }

  /** Gắn ảnh vừa upload làm avatar, sau khi kiểm tra ảnh có thật, đúng chủ, đúng loại và kích thước. */
  async confirmAvatar(userId: string, key: string): Promise<CurrentUser> {
    const disk = this.storage.disk(PUBLIC_DISK);
    if (!key.startsWith(`avatars/${userId}/`) || !(await disk.exists(key))) {
      throw new AppException(ErrorCode.UPLOAD_INVALID, 'Uploaded file not found');
    }
    const file = await disk.stat(key);
    const allowed = (AVATAR_CONTENT_TYPES as readonly string[]).includes(file.contentType);
    if (!allowed || file.size > AVATAR_MAX_BYTES) {
      await disk.delete(key);
      throw new AppException(ErrorCode.UPLOAD_INVALID, 'Uploaded file is not a valid avatar');
    }

    const previous = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { avatarKey: true },
    });
    await this.prisma.user.update({ where: { id: userId }, data: { avatarKey: key } });
    if (previous.avatarKey && previous.avatarKey !== key) {
      await disk.delete(previous.avatarKey);
    }
    return this.getCurrentUser(userId);
  }

  async removeAvatar(userId: string): Promise<CurrentUser> {
    const previous = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { avatarKey: true },
    });
    if (previous.avatarKey) {
      await this.prisma.user.update({ where: { id: userId }, data: { avatarKey: null } });
      await this.storage.disk(PUBLIC_DISK).delete(previous.avatarKey);
    }
    return this.getCurrentUser(userId);
  }

  avatarUrl(key: string | null): string | null {
    return key ? this.storage.disk(PUBLIC_DISK).url(key) : null;
  }
}

