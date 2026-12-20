import { HttpStatus, Injectable } from '@nestjs/common';
import { Storage } from '@nestjs/storage';
import {
  ErrorCode,
  IDENTITY_IMAGE_MAX_BYTES,
  IMAGE_CONTENT_TYPES,
  IMAGE_EXTENSIONS,
  identityDocumentNeedsBack,
  type IdentityImageKind,
  type IdentitySubmitInput,
  type IdentityUploadRequest,
  type ImageUploadTicket,
  type MyIdentityVerification,
} from '@beeana/shared';
import { randomUUID } from 'node:crypto';
import { AppException } from '../common/errors/app.exception.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PRIVATE_DISK } from '../storage/storage.config.js';

/** Object key của ảnh giấy tờ: thư mục theo user, tên bắt đầu bằng loại ảnh */
export function identityKeyPrefix(userId: string, kind: IdentityImageKind) {
  return `identity/${userId}/${kind}-`;
}

/**
 * Xác minh danh tính giả lập (C8). Ảnh giấy tờ và selfie nằm ở bucket private, không có URL
 * công khai; chỉ admin xem được qua URL ký tạm thời (xem AdminIdentityService).
 */
@Injectable()
export class IdentityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: Storage,
  ) {}

  async getMine(userId: string): Promise<MyIdentityVerification> {
    const [user, latest] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { identityVerifiedAt: true },
      }),
      this.prisma.identityVerification.findFirst({
        where: { userId },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    return {
      status: latest?.status ?? 'NONE',
      verified: user.identityVerifiedAt !== null,
      documentType: latest?.documentType ?? null,
      rejectionReason: latest?.rejectionReason ?? null,
      submittedAt: latest?.createdAt.toISOString() ?? null,
      reviewedAt: latest?.reviewedAt?.toISOString() ?? null,
    };
  }

  async createUpload(userId: string, input: IdentityUploadRequest): Promise<ImageUploadTicket> {
    await this.ensureCanSubmit(userId);
    const key = `${identityKeyPrefix(userId, input.kind)}${randomUUID()}.${IMAGE_EXTENSIONS[input.contentType]}`;
    const upload = await this.storage.disk(PRIVATE_DISK).signedUpload(key, {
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

  /** Gửi hồ sơ: kiểm tra từng ảnh đã upload đúng chỗ, đúng loại, rồi tạo hồ sơ chờ duyệt */
  async submit(userId: string, input: IdentitySubmitInput): Promise<MyIdentityVerification> {
    await this.ensureCanSubmit(userId);
    const needsBack = identityDocumentNeedsBack(input.documentType);
    await this.verifyImage(userId, 'front', input.frontImageKey);
    if (needsBack) {
      await this.verifyImage(userId, 'back', input.backImageKey!);
    }
    await this.verifyImage(userId, 'selfie', input.selfieImageKey);

    try {
      await this.prisma.identityVerification.create({
        data: {
          userId,
          documentType: input.documentType,
          frontImageKey: input.frontImageKey,
          backImageKey: needsBack ? input.backImageKey : null,
          selfieImageKey: input.selfieImageKey,
          legalFullName: input.legalFullName,
          dateOfBirth: new Date(`${input.dateOfBirth}T00:00:00Z`),
          // Gửi từ trang đặt phòng: khi duyệt xong, thông báo có link quay lại đúng kỳ ở đó
          resumeStay: input.resumeStay ?? undefined,
        },
      });
    } catch (error) {
      // Hai lần gửi cùng lúc: chỉ mục unique "một hồ sơ chờ duyệt mỗi user" chặn lần thứ hai
      if ((error as { code?: unknown } | null)?.code === 'P2002') {
        throw this.pendingExists();
      }
      throw error;
    }
    return this.getMine(userId);
  }

  private async ensureCanSubmit(userId: string) {
    const [user, pending] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { identityVerifiedAt: true },
      }),
      this.prisma.identityVerification.count({ where: { userId, status: 'PENDING' } }),
    ]);
    if (user.identityVerifiedAt) {
      throw new AppException(
        ErrorCode.IDENTITY_ALREADY_VERIFIED,
        'Identity is already verified',
        HttpStatus.CONFLICT,
      );
    }
    if (pending > 0) {
      throw this.pendingExists();
    }
  }

  private async verifyImage(userId: string, kind: IdentityImageKind, key: string) {
    const disk = this.storage.disk(PRIVATE_DISK);
    if (!key.startsWith(identityKeyPrefix(userId, kind)) || !(await disk.exists(key))) {
      throw new AppException(ErrorCode.UPLOAD_INVALID, `Uploaded ${kind} image not found`);
    }
    const file = await disk.stat(key);
    const allowed = (IMAGE_CONTENT_TYPES as readonly string[]).includes(file.contentType);
    if (!allowed || file.size > IDENTITY_IMAGE_MAX_BYTES) {
      await disk.delete(key);
      throw new AppException(ErrorCode.UPLOAD_INVALID, `Uploaded ${kind} image is not valid`);
    }
  }

  private pendingExists() {
    return new AppException(
      ErrorCode.IDENTITY_PENDING_EXISTS,
      'A verification request is already pending review',
      HttpStatus.CONFLICT,
    );
  }
}
