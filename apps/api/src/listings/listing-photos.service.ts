import { HttpStatus, Injectable } from '@nestjs/common';
import { Storage } from '@nestjs/storage';
import {
  ErrorCode,
  IMAGE_CONTENT_TYPES,
  IMAGE_EXTENSIONS,
  LISTING_PHOTOS_MAX,
  LISTING_PHOTOS_MIN,
  LISTING_PHOTO_MAX_BYTES,
  listingStepNumber,
  type ImageUploadRequest,
  type ImageUploadTicket,
  type ListingDetail,
  type ListingPhotoConfirmInput,
  type ListingStatus,
} from '@beeana/shared';
import { randomUUID } from 'node:crypto';
import { AppException } from '../common/errors/app.exception.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PUBLIC_DISK } from '../storage/storage.config.js';
import { HostListingsService, advanceStep } from './host-listings.service.js';

type Tx = Prisma.TransactionClient;

/** Listing đã qua duyệt phải luôn giữ đủ số ảnh tối thiểu; nháp thì thêm bớt thoải mái */
const PHOTO_MINIMUM_ENFORCED: readonly ListingStatus[] = ['APPROVED', 'PUBLISHED', 'UNLISTED'];

const PHOTOS_STEP = listingStepNumber('photos');

/**
 * Ảnh listing (H1 bước 5, C5): trình duyệt PUT ảnh thẳng lên bucket public bằng URL ký sẵn,
 * rồi báo key để API kiểm tra và gắn vào listing. Ảnh position 0 là ảnh bìa.
 */
@Injectable()
export class ListingPhotosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: Storage,
    private readonly listings: HostListingsService,
  ) {}

  async createUpload(
    hostId: string,
    listingId: string,
    input: ImageUploadRequest,
  ): Promise<ImageUploadTicket> {
    await this.prisma.$transaction(async (tx) => {
      await this.listings.lockEditable(tx, hostId, listingId);
      await this.ensureRoomForPhoto(tx, listingId);
    });
    const key = `listings/${listingId}/${randomUUID()}.${IMAGE_EXTENSIONS[input.contentType]}`;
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

  /** Gắn ảnh vừa upload vào cuối danh sách, sau khi kiểm tra ảnh có thật, đúng loại và kích thước */
  async confirm(
    hostId: string,
    listingId: string,
    input: ListingPhotoConfirmInput,
  ): Promise<ListingDetail> {
    const disk = this.storage.disk(PUBLIC_DISK);
    if (!input.key.startsWith(`listings/${listingId}/`) || !(await disk.exists(input.key))) {
      throw new AppException(ErrorCode.UPLOAD_INVALID, 'Uploaded file not found');
    }
    const file = await disk.stat(input.key);
    const allowed = (IMAGE_CONTENT_TYPES as readonly string[]).includes(file.contentType);
    if (!allowed || file.size > LISTING_PHOTO_MAX_BYTES) {
      await disk.delete(input.key);
      throw new AppException(ErrorCode.UPLOAD_INVALID, 'Uploaded file is not a valid image');
    }

    await this.prisma.$transaction(async (tx) => {
      const listing = await this.listings.lockEditable(tx, hostId, listingId);
      // Gửi xác nhận hai lần (mạng chập chờn): ảnh đã gắn rồi thì thôi
      const existing = await tx.listingPhoto.findFirst({
        where: { listingId, objectKey: input.key },
      });
      if (existing) {
        return;
      }
      const count = await this.ensureRoomForPhoto(tx, listingId);
      await tx.listingPhoto.create({
        data: {
          listingId,
          objectKey: input.key,
          position: count,
          width: input.width ?? null,
          height: input.height ?? null,
        },
      });
      await this.markPhotosStep(tx, listingId, listing.lastCompletedStep, count + 1);
    });
    return this.listings.get(hostId, listingId);
  }

  async remove(hostId: string, listingId: string, photoId: string): Promise<ListingDetail> {
    const objectKey = await this.prisma.$transaction(async (tx) => {
      const listing = await this.listings.lockEditable(tx, hostId, listingId);
      const photos = await tx.listingPhoto.findMany({
        where: { listingId },
        orderBy: { position: 'asc' },
      });
      const photo = photos.find((item) => item.id === photoId);
      if (!photo) {
        throw new AppException(ErrorCode.NOT_FOUND, 'Photo not found', HttpStatus.NOT_FOUND);
      }
      if (PHOTO_MINIMUM_ENFORCED.includes(listing.status) && photos.length <= LISTING_PHOTOS_MIN) {
        throw new AppException(
          ErrorCode.LISTING_PHOTO_LIMIT,
          `A listing that has been approved needs at least ${LISTING_PHOTOS_MIN} photos`,
          HttpStatus.CONFLICT,
        );
      }
      await tx.listingPhoto.delete({ where: { id: photoId } });
      // Đánh số lại cho liền mạch, để ảnh kế tiếp thành ảnh bìa nếu vừa xóa ảnh bìa
      const remaining = photos.filter((item) => item.id !== photoId);
      await this.writePositions(tx, remaining.map((item) => item.id));
      await tx.listing.update({ where: { id: listingId }, data: { updatedAt: new Date() } });
      return photo.objectKey;
    });
    await this.storage.disk(PUBLIC_DISK).delete(objectKey);
    return this.listings.get(hostId, listingId);
  }

  /** Sắp xếp lại ảnh; ảnh đầu tiên thành ảnh bìa. Phải gửi đủ mọi ảnh của listing. */
  async reorder(hostId: string, listingId: string, photoIds: string[]): Promise<ListingDetail> {
    await this.prisma.$transaction(async (tx) => {
      const listing = await this.listings.lockEditable(tx, hostId, listingId);
      const photos = await tx.listingPhoto.findMany({
        where: { listingId },
        select: { id: true },
      });
      const current = new Set(photos.map((photo) => photo.id));
      const sameSet =
        photoIds.length === current.size &&
        new Set(photoIds).size === photoIds.length &&
        photoIds.every((id) => current.has(id));
      if (!sameSet) {
        throw new AppException(
          ErrorCode.BAD_REQUEST,
          'photoIds must list every photo of the listing exactly once',
        );
      }
      await this.writePositions(tx, photoIds);
      await this.markPhotosStep(tx, listingId, listing.lastCompletedStep, photoIds.length);
    });
    return this.listings.get(hostId, listingId);
  }

  /** Số ảnh hiện có; báo lỗi nếu đã đủ tối đa */
  private async ensureRoomForPhoto(tx: Tx, listingId: string): Promise<number> {
    const count = await tx.listingPhoto.count({ where: { listingId } });
    if (count >= LISTING_PHOTOS_MAX) {
      throw new AppException(
        ErrorCode.LISTING_PHOTO_LIMIT,
        `A listing can have at most ${LISTING_PHOTOS_MAX} photos`,
        HttpStatus.CONFLICT,
      );
    }
    return count;
  }

  private async writePositions(tx: Tx, orderedIds: string[]) {
    for (const [position, id] of orderedIds.entries()) {
      await tx.listingPhoto.update({ where: { id }, data: { position } });
    }
  }

  /** Bước ảnh tính là xong khi đã có đủ số ảnh tối thiểu; luôn cập nhật updatedAt của listing */
  private async markPhotosStep(tx: Tx, listingId: string, current: number, photoCount: number) {
    await tx.listing.update({
      where: { id: listingId },
      data: {
        lastCompletedStep:
          photoCount >= LISTING_PHOTOS_MIN ? advanceStep(current, PHOTOS_STEP) : current,
      },
    });
  }
}
