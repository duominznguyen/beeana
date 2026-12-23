import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { Storage } from '@nestjs/storage';
import {
  EDITABLE_LISTING_STATUSES,
  ErrorCode,
  LISTING_STEPS,
  ValidationMessage,
  listingStepNumber,
  type AuditAction,
  type HostOverview,
  type ListingDetail,
  type ListingStatus,
  type ListingStep,
  type listingAmenitiesSchema,
  type listingBookingSchema,
  type listingCapacitySchema,
  type listingDescriptionSchema,
  type listingLocationSchema,
  type listingPricingSchema,
  type listingRulesSchema,
  type listingTypeSchema,
} from '@beeana/shared';
import type { z } from 'zod';
import type { AuthUser } from '../auth/auth-user.js';
import { AppException } from '../common/errors/app.exception.js';
import type { BedType, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { PUBLIC_DISK } from '../storage/storage.config.js';
import { approximateLocation } from './approximate-location.js';
import { approvedListingData, lockHost, lockListing, type LockedListing } from './listing-locks.js';
import {
  ListingMapper,
  listingCoverInclude,
  listingDetailInclude,
  missingSteps,
} from './listing.mapper.js';

type Tx = Prisma.TransactionClient;
type StepWriter = (tx: Tx, listing: LockedListing) => Promise<Prisma.ListingUpdateInput>;

/** Host xóa được listing chưa từng được duyệt (nên chưa thể có booking) */
const DELETABLE_STATUSES: readonly ListingStatus[] = ['DRAFT', 'REJECTED'];

/**
 * Bước cao nhất đã hoàn thành sau khi lưu `step`. Chỉ tiến lên khi các bước trước đã xong,
 * để "lastCompletedStep = n" luôn nghĩa là host đã lưu qua cả n bước đầu.
 */
export function advanceStep(current: number, step: number): number {
  return step <= current + 1 ? Math.max(current, step) : current;
}

/** Gộp các dòng giường cùng loại trong một phòng (mỗi loại một dòng trong database) */
function mergeBeds(beds: { type: BedType; quantity: number }[]) {
  const byType = new Map<BedType, number>();
  for (const bed of beds) {
    byType.set(bed.type, (byType.get(bed.type) ?? 0) + bed.quantity);
  }
  return [...byType].map(([type, quantity]) => ({ type, quantity }));
}

/** Host tạo, sửa từng bước, gửi duyệt và quản lý listing của mình (H1, H2) */
@Injectable()
export class HostListingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mapper: ListingMapper,
    private readonly settings: SettingsService,
    private readonly storage: Storage,
  ) {}

  async overview(user: AuthUser): Promise<HostOverview> {
    const [listings, host, promo, weeklyMinNights, monthlyMinNights] = await Promise.all([
      this.prisma.listing.findMany({
        where: { hostId: user.id },
        include: listingCoverInclude,
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.user.findUniqueOrThrow({
        where: { id: user.id },
        select: { emailVerifiedAt: true, identityVerifiedAt: true },
      }),
      this.settings.get('discount.newListingPromo'),
      this.settings.get('discount.weeklyMinNights'),
      this.settings.get('discount.monthlyMinNights'),
    ]);
    return {
      listings: listings.map((listing) => this.mapper.toSummary(listing)),
      emailVerified: host.emailVerifiedAt !== null,
      identityVerified: host.identityVerifiedAt !== null,
      newListingPromo: promo,
      weeklyDiscountMinNights: weeklyMinNights,
      monthlyDiscountMinNights: monthlyMinNights,
    };
  }

  async create(hostId: string): Promise<ListingDetail> {
    const listing = await this.prisma.listing.create({
      data: { hostId },
      include: listingDetailInclude,
    });
    return this.mapper.toDetail(listing);
  }

  /** Listing của chính host. Listing của người khác cũng trả 404 để không lộ là có tồn tại. */
  async get(hostId: string, id: string): Promise<ListingDetail> {
    const listing = await this.prisma.listing.findFirst({
      where: { id, hostId },
      include: listingDetailInclude,
    });
    if (!listing) {
      throw new NotFoundException();
    }
    return this.mapper.toDetail(listing);
  }

  // Từng bước của wizard

  updateType(hostId: string, id: string, input: z.output<typeof listingTypeSchema>) {
    return this.saveStep(hostId, id, 'type', async () => input);
  }

  updateLocation(hostId: string, id: string, input: z.output<typeof listingLocationSchema>) {
    return this.saveStep(hostId, id, 'location', async (tx) => {
      const current = await tx.listing.findUniqueOrThrow({
        where: { id },
        select: { latitude: true, longitude: true, approxLatitude: true },
      });
      const moved =
        current.approxLatitude === null ||
        current.latitude !== input.latitude ||
        current.longitude !== input.longitude;
      return {
        ...input,
        ...(moved && approximateLocation(input.latitude, input.longitude)),
      };
    });
  }

  updateCapacity(hostId: string, id: string, input: z.output<typeof listingCapacitySchema>) {
    return this.saveStep(hostId, id, 'capacity', async (tx) => {
      await tx.listingRoom.deleteMany({ where: { listingId: id } });
      for (const [position, room] of input.rooms.entries()) {
        await tx.listingRoom.create({
          data: {
            listingId: id,
            type: room.type,
            name: room.name,
            position,
            beds: { create: mergeBeds(room.beds) },
          },
        });
      }
      return {
        maxGuests: input.maxGuests,
        bathrooms: input.bathrooms,
        bedrooms: input.rooms.filter((room) => room.type === 'BEDROOM').length,
        beds: input.rooms.reduce(
          (total, room) => total + room.beds.reduce((sum, bed) => sum + bed.quantity, 0),
          0,
        ),
      };
    });
  }

  updateAmenities(hostId: string, id: string, input: z.output<typeof listingAmenitiesSchema>) {
    return this.saveStep(hostId, id, 'amenities', async (tx) => {
      const ids = [...new Set(input.amenityIds)];
      const known = await tx.amenity.count({ where: { id: { in: ids }, isActive: true } });
      if (known !== ids.length) {
        throw new AppException(ErrorCode.BAD_REQUEST, 'Unknown or inactive amenity');
      }
      await tx.listingAmenity.deleteMany({ where: { listingId: id } });
      await tx.listingAmenity.createMany({
        data: ids.map((amenityId) => ({ listingId: id, amenityId })),
      });
      return {};
    });
  }

  updateDescription(hostId: string, id: string, input: z.output<typeof listingDescriptionSchema>) {
    return this.saveStep(hostId, id, 'description', async () => input);
  }

  updatePricing(hostId: string, id: string, input: z.output<typeof listingPricingSchema>) {
    return this.saveStep(hostId, id, 'pricing', async () => ({
      ...input,
      basePrice: BigInt(input.basePrice),
    }));
  }

  updateBooking(hostId: string, id: string, input: z.output<typeof listingBookingSchema>) {
    return this.saveStep(hostId, id, 'booking', async () => ({
      ...input,
      // Tùy chọn này chỉ có nghĩa khi bật Instant Book
      instantBookRequiresGoodTrackRecord: input.instantBook && input.instantBookRequiresGoodTrackRecord,
    }));
  }

  updateRules(hostId: string, id: string, input: z.output<typeof listingRulesSchema>) {
    return this.saveStep(hostId, id, 'rules', async () => input);
  }

  /**
   * Lưu một bước: khóa listing, kiểm tra quyền sửa, ghi dữ liệu và tiến lastCompletedStep,
   * tất cả trong một transaction.
   */
  async saveStep(
    hostId: string,
    id: string,
    step: ListingStep,
    write: StepWriter,
  ): Promise<ListingDetail> {
    await this.prisma.$transaction(async (tx) => {
      const listing = await this.lockEditable(tx, hostId, id);
      const data = await write(tx, listing);
      await tx.listing.update({
        where: { id },
        data: {
          ...data,
          lastCompletedStep: advanceStep(listing.lastCompletedStep, listingStepNumber(step)),
        },
      });
    });
    return this.get(hostId, id);
  }

  /** Khóa listing của host để sửa. Không có thì 404; đang chờ duyệt hoặc bị admin ẩn thì 409. */
  async lockEditable(tx: Tx, hostId: string, id: string): Promise<LockedListing> {
    const listing = await lockListing(tx, id, hostId);
    if (!listing) {
      throw new NotFoundException();
    }
    if (!EDITABLE_LISTING_STATUSES.includes(listing.status)) {
      throw new AppException(
        ErrorCode.LISTING_NOT_EDITABLE,
        `Listing cannot be edited while ${listing.status}`,
        HttpStatus.CONFLICT,
      );
    }
    return listing;
  }

  // Vòng đời

  /** Gửi duyệt (A3). Cần email đã xác minh và đủ thông tin ở mọi bước. */
  async submit(user: AuthUser, id: string): Promise<ListingDetail> {
    if (!user.emailVerified) {
      throw new AppException(
        ErrorCode.EMAIL_NOT_VERIFIED,
        'Verify your email before submitting a listing',
        HttpStatus.FORBIDDEN,
      );
    }
    await this.prisma.$transaction(async (tx) => {
      const locked = await lockListing(tx, id, user.id);
      if (!locked) {
        throw new NotFoundException();
      }
      if (locked.status !== 'DRAFT' && locked.status !== 'REJECTED') {
        throw this.statusConflict(locked.status, 'submit');
      }
      const listing = await tx.listing.findUniqueOrThrow({
        where: { id },
        include: listingDetailInclude,
      });
      const missing = missingSteps(listing);
      if (missing.length > 0) {
        throw new AppException(
          ErrorCode.LISTING_INCOMPLETE,
          `Listing is missing: ${missing.join(', ')}`,
          HttpStatus.BAD_REQUEST,
          missing.map((step) => ({ path: step, message: ValidationMessage.stepIncomplete })),
        );
      }
      await tx.listing.update({
        where: { id },
        data: {
          status: 'PENDING_REVIEW',
          submittedAt: new Date(),
          moderationReason: null,
          lastCompletedStep: LISTING_STEPS.length,
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: 'listing.submitted' satisfies AuditAction,
          entityType: 'Listing',
          entityId: id,
          metadata: { resubmitted: locked.status === 'REJECTED' },
        },
      });
    });
    return this.get(user.id, id);
  }

  /** Host tạm ẩn listing đã duyệt (H2) */
  async unlist(hostId: string, id: string): Promise<ListingDetail> {
    await this.prisma.$transaction(async (tx) => {
      const listing = await lockListing(tx, id, hostId);
      if (!listing) {
        throw new NotFoundException();
      }
      if (listing.status !== 'PUBLISHED' && listing.status !== 'APPROVED') {
        throw this.statusConflict(listing.status, 'unlist');
      }
      await tx.listing.update({ where: { id }, data: { status: 'UNLISTED' } });
      await this.audit(tx, hostId, 'listing.unlisted', id);
    });
    return this.get(hostId, id);
  }

  /** Hiện lại listing đã tạm ẩn: công khai ngay nếu host đã xác minh danh tính */
  async relist(hostId: string, id: string): Promise<ListingDetail> {
    await this.prisma.$transaction(async (tx) => {
      // Khóa host trước listing, cùng thứ tự với lúc admin duyệt (xem listing-locks.ts)
      const { identityVerified } = await lockHost(tx, hostId);
      const listing = await lockListing(tx, id, hostId);
      if (!listing) {
        throw new NotFoundException();
      }
      if (listing.status !== 'UNLISTED') {
        throw this.statusConflict(listing.status, 'relist');
      }
      await tx.listing.update({
        where: { id },
        data: approvedListingData(listing, identityVerified),
      });
      await this.audit(tx, hostId, 'listing.relisted', id);
    });
    return this.get(hostId, id);
  }

  /** Xóa listing chưa từng được duyệt, kèm ảnh trên kho file */
  async remove(hostId: string, id: string): Promise<void> {
    const photoKeys = await this.prisma.$transaction(async (tx) => {
      const listing = await lockListing(tx, id, hostId);
      if (!listing) {
        throw new NotFoundException();
      }
      if (!DELETABLE_STATUSES.includes(listing.status)) {
        throw this.statusConflict(listing.status, 'delete');
      }
      const photos = await tx.listingPhoto.findMany({
        where: { listingId: id },
        select: { objectKey: true },
      });
      await tx.listing.delete({ where: { id } });
      return photos.map((photo) => photo.objectKey);
    });
    const disk = this.storage.disk(PUBLIC_DISK);
    await Promise.all(photoKeys.map((key) => disk.delete(key)));
  }

  private statusConflict(status: ListingStatus, action: string) {
    return new AppException(
      ErrorCode.LISTING_STATUS_CONFLICT,
      `Cannot ${action} a listing that is ${status}`,
      HttpStatus.CONFLICT,
    );
  }

  private audit(tx: Tx, actorId: string, action: AuditAction, listingId: string) {
    return tx.auditLog.create({
      data: { actorId, action, entityType: 'Listing', entityId: listingId },
    });
  }
}
