import { Injectable } from '@nestjs/common';
import { Storage } from '@nestjs/storage';
import {
  BED_TYPES,
  LISTING_PHOTOS_MIN,
  listingStepNumber,
  type HostListingSummary,
  type ListingDetail,
  type ListingStep,
} from '@beeana/shared';
import type { Listing, ListingPhoto, Prisma } from '../generated/prisma/client.js';
import { PUBLIC_DISK } from '../storage/storage.config.js';

/** Những quan hệ cần nạp để dựng ListingDetail */
export const listingDetailInclude = {
  photos: { orderBy: { position: 'asc' } },
  rooms: { orderBy: { position: 'asc' }, include: { beds: true } },
  // Tiện nghi admin đã ẩn (A4) không còn chọn được: bỏ khỏi bước Tiện nghi để lưu lại không bị từ chối
  amenities: { where: { amenity: { isActive: true } }, select: { amenityId: true } },
} satisfies Prisma.ListingInclude;

export type ListingWithDetail = Prisma.ListingGetPayload<{ include: typeof listingDetailInclude }>;

/** Ảnh bìa (position nhỏ nhất) để hiện ở danh sách */
export const listingCoverInclude = {
  photos: { orderBy: { position: 'asc' }, take: 1 },
} satisfies Prisma.ListingInclude;

type ListingWithCover = Listing & { photos: ListingPhoto[] };

/**
 * Bước nào còn thiếu thông tin. Bước tiện nghi và hình thức đặt không có trường bắt buộc
 * (mọi giá trị mặc định đều hợp lệ), nên tính là xong khi host đã lưu qua bước đó.
 */
export function missingSteps(listing: ListingWithDetail): ListingStep[] {
  const done = (step: ListingStep) => listing.lastCompletedStep >= listingStepNumber(step);
  const checks: Record<Exclude<ListingStep, 'review'>, boolean> = {
    type: listing.propertyType !== null && listing.roomType !== null,
    location:
      !!listing.formattedAddress &&
      !!listing.addressLine &&
      !!listing.province &&
      !!listing.countryCode &&
      listing.latitude !== null &&
      listing.longitude !== null,
    capacity: listing.rooms.some((room) => room.beds.length > 0),
    amenities: done('amenities'),
    photos: listing.photos.length >= LISTING_PHOTOS_MIN,
    description: !!listing.title && !!listing.description,
    pricing: listing.basePrice !== null,
    booking: done('booking'),
    rules: !!listing.checkInStartTime && !!listing.checkOutTime,
  };
  return (Object.keys(checks) as (keyof typeof checks)[]).filter((step) => !checks[step]);
}

/** Chuyển listing trong database thành dữ liệu trả về cho host và admin */
@Injectable()
export class ListingMapper {
  constructor(private readonly storage: Storage) {}

  photoUrl(key: string): string {
    return this.storage.disk(PUBLIC_DISK).url(key);
  }

  toDetail(listing: ListingWithDetail): ListingDetail {
    return {
      id: listing.id,
      status: listing.status,
      lastCompletedStep: listing.lastCompletedStep,
      missingSteps: missingSteps(listing),

      propertyType: listing.propertyType,
      roomType: listing.roomType,
      location:
        listing.formattedAddress && listing.latitude !== null && listing.longitude !== null
          ? {
              osmPlaceId: listing.osmPlaceId,
              formattedAddress: listing.formattedAddress,
              addressLine: listing.addressLine ?? '',
              ward: listing.ward,
              district: listing.district,
              province: listing.province ?? '',
              countryCode: listing.countryCode ?? 'VN',
              postalCode: listing.postalCode,
              latitude: listing.latitude,
              longitude: listing.longitude,
            }
          : null,

      maxGuests: listing.maxGuests,
      bedrooms: listing.bedrooms,
      beds: listing.beds,
      bathrooms: listing.bathrooms,
      rooms: listing.rooms.map((room) => ({
        type: room.type,
        name: room.name,
        beds: room.beds
          .map((bed) => ({ type: bed.type, quantity: bed.quantity }))
          .sort((a, b) => BED_TYPES.indexOf(a.type) - BED_TYPES.indexOf(b.type)),
      })),
      amenityIds: listing.amenities.map((item) => item.amenityId),
      photos: listing.photos.map((photo) => ({
        id: photo.id,
        url: this.photoUrl(photo.objectKey),
        position: photo.position,
        width: photo.width,
        height: photo.height,
      })),

      title: listing.title,
      description: listing.description,

      currency: listing.currency,
      basePrice: listing.basePrice === null ? null : Number(listing.basePrice),
      weeklyDiscountPercent: listing.weeklyDiscountPercent,
      monthlyDiscountPercent: listing.monthlyDiscountPercent,
      newListingPromoEnabled: listing.newListingPromoEnabled,

      instantBook: listing.instantBook,
      instantBookRequiresGoodTrackRecord: listing.instantBookRequiresGoodTrackRecord,
      minNights: listing.minNights,
      maxNights: listing.maxNights,

      cancellationPolicy: listing.cancellationPolicy,
      checkInStartTime: listing.checkInStartTime,
      checkInEndTime: listing.checkInEndTime,
      checkOutTime: listing.checkOutTime,
      petsAllowed: listing.petsAllowed,
      smokingAllowed: listing.smokingAllowed,
      eventsAllowed: listing.eventsAllowed,
      additionalRules: listing.additionalRules,
      checkInInstructions: listing.checkInInstructions,

      moderationReason: listing.moderationReason,
      submittedAt: listing.submittedAt?.toISOString() ?? null,
      approvedAt: listing.approvedAt?.toISOString() ?? null,
      publishedAt: listing.publishedAt?.toISOString() ?? null,
      createdAt: listing.createdAt.toISOString(),
      updatedAt: listing.updatedAt.toISOString(),
    };
  }

  toSummary(listing: ListingWithCover): HostListingSummary {
    const cover = listing.photos[0];
    return {
      id: listing.id,
      status: listing.status,
      title: listing.title,
      coverPhotoUrl: cover ? this.photoUrl(cover.objectKey) : null,
      propertyType: listing.propertyType,
      province: listing.province,
      lastCompletedStep: listing.lastCompletedStep,
      moderationReason: listing.moderationReason,
      updatedAt: listing.updatedAt.toISOString(),
    };
  }
}
