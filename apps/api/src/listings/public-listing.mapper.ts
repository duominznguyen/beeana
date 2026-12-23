import { Injectable } from '@nestjs/common';
import { Storage } from '@nestjs/storage';
import {
  BED_TYPES,
  type AmenityGroupDto,
  type CancellationRule,
  type HostResponseStats,
  type ListingCard,
  type ListingCardStay,
  type PublicListingDetail,
  type StayQuote,
} from '@beeana/shared';
import type { Prisma } from '../generated/prisma/client.js';
import { PUBLIC_DISK } from '../storage/storage.config.js';

/*
 * Dữ liệu listing cho khách (G1, G3, G6). Chỉ đọc các cột công khai bằng `select`, để vị trí thật,
 * địa chỉ chính xác và id đối tượng OSM (trỏ thẳng tới ngôi nhà) không bao giờ ra khỏi API.
 */

/** Listing khách xem được: đã xuất bản và host không bị khóa */
export const PUBLIC_LISTING_WHERE = {
  status: 'PUBLISHED',
  host: { status: 'ACTIVE' },
} satisfies Prisma.ListingWhereInput;

/** Số ảnh trên mỗi thẻ kết quả */
const CARD_PHOTOS = 5;

export const listingCardSelect = {
  id: true,
  title: true,
  propertyType: true,
  roomType: true,
  ward: true,
  province: true,
  approxLatitude: true,
  approxLongitude: true,
  maxGuests: true,
  bedrooms: true,
  beds: true,
  bathrooms: true,
  ratingAvg: true,
  reviewCount: true,
  instantBook: true,
  currency: true,
  basePrice: true,
  photos: { orderBy: { position: 'asc' }, take: CARD_PHOTOS, select: { objectKey: true } },
  host: { select: { isSuperhost: true } },
} satisfies Prisma.ListingSelect;

export type ListingCardRow = Prisma.ListingGetPayload<{ select: typeof listingCardSelect }>;

export const publicListingSelect = {
  id: true,
  title: true,
  description: true,
  propertyType: true,
  roomType: true,
  ward: true,
  district: true,
  province: true,
  approxLatitude: true,
  approxLongitude: true,
  maxGuests: true,
  bedrooms: true,
  beds: true,
  bathrooms: true,
  currency: true,
  basePrice: true,
  weeklyDiscountPercent: true,
  monthlyDiscountPercent: true,
  instantBook: true,
  minNights: true,
  maxNights: true,
  cancellationPolicy: true,
  checkInStartTime: true,
  checkInEndTime: true,
  checkOutTime: true,
  petsAllowed: true,
  smokingAllowed: true,
  eventsAllowed: true,
  additionalRules: true,
  ratingAvg: true,
  reviewCount: true,
  publishedAt: true,
  photos: {
    orderBy: { position: 'asc' },
    select: { id: true, objectKey: true, position: true, width: true, height: true },
  },
  rooms: {
    orderBy: { position: 'asc' },
    select: { type: true, name: true, beds: { select: { type: true, quantity: true } } },
  },
  amenities: {
    where: { amenity: { isActive: true } },
    select: {
      amenity: {
        select: {
          id: true,
          key: true,
          name: true,
          icon: true,
          position: true,
          group: { select: { key: true, name: true, position: true } },
        },
      },
    },
  },
  host: {
    select: {
      id: true,
      firstName: true,
      bio: true,
      avatarKey: true,
      identityVerifiedAt: true,
      isSuperhost: true,
      createdAt: true,
    },
  },
} satisfies Prisma.ListingSelect;

export type PublicListingRow = Prisma.ListingGetPayload<{ select: typeof publicListingSelect }>;

/** Phần của trang chi tiết không lấy thẳng từ listing */
export interface PublicListingExtras {
  weeklyDiscountMinNights: number;
  monthlyDiscountMinNights: number;
  newListingPromoPercent: number | null;
  /** Tỷ lệ/thời gian phản hồi 30 ngày gần nhất của host */
  hostResponse: HostResponseStats;
  /** Quy tắc hiện hành của chính sách hủy của listing */
  cancellationRule: CancellationRule;
}

/** Cột bắt buộc với listing đã xuất bản (đã kiểm tra lúc gửi duyệt) */
function required<T>(value: T | null, field: string): T {
  if (value === null) {
    throw new Error(`Published listing is missing ${field}`);
  }
  return value;
}

@Injectable()
export class PublicListingMapper {
  constructor(private readonly storage: Storage) {}

  url(key: string): string {
    return this.storage.disk(PUBLIC_DISK).url(key);
  }

  toCard(row: ListingCardRow, quote: StayQuote | null = null): ListingCard {
    const stay: ListingCardStay | null = quote && {
      nights: quote.nights,
      subtotal: quote.subtotal,
      discount: quote.discount,
      total: quote.total,
    };
    return {
      id: row.id,
      title: required(row.title, 'title'),
      propertyType: required(row.propertyType, 'propertyType'),
      roomType: required(row.roomType, 'roomType'),
      ward: row.ward,
      province: required(row.province, 'province'),
      position: {
        lat: required(row.approxLatitude, 'approxLatitude'),
        lng: required(row.approxLongitude, 'approxLongitude'),
      },
      photoUrls: row.photos.map((photo) => this.url(photo.objectKey)),
      maxGuests: row.maxGuests,
      bedrooms: row.bedrooms,
      beds: row.beds,
      bathrooms: row.bathrooms,
      ratingAvg: row.ratingAvg,
      reviewCount: row.reviewCount,
      hostIsSuperhost: row.host.isSuperhost,
      instantBook: row.instantBook,
      currency: row.currency,
      basePrice: Number(required(row.basePrice, 'basePrice')),
      stay,
    };
  }

  toDetail(row: PublicListingRow, extras: PublicListingExtras): PublicListingDetail {
    return {
      id: row.id,
      title: required(row.title, 'title'),
      description: required(row.description, 'description'),
      propertyType: required(row.propertyType, 'propertyType'),
      roomType: required(row.roomType, 'roomType'),
      ward: row.ward,
      district: row.district,
      province: required(row.province, 'province'),
      position: {
        lat: required(row.approxLatitude, 'approxLatitude'),
        lng: required(row.approxLongitude, 'approxLongitude'),
      },

      maxGuests: row.maxGuests,
      bedrooms: row.bedrooms,
      beds: row.beds,
      bathrooms: row.bathrooms,
      rooms: row.rooms.map((room) => ({
        type: room.type,
        name: room.name,
        beds: room.beds
          .map((bed) => ({ type: bed.type, quantity: bed.quantity }))
          .sort((a, b) => BED_TYPES.indexOf(a.type) - BED_TYPES.indexOf(b.type)),
      })),
      photos: row.photos.map((photo) => ({
        id: photo.id,
        url: this.url(photo.objectKey),
        position: photo.position,
        width: photo.width,
        height: photo.height,
      })),
      amenities: groupAmenities(row.amenities.map((item) => item.amenity)),

      currency: row.currency,
      basePrice: Number(required(row.basePrice, 'basePrice')),
      weeklyDiscountPercent: row.weeklyDiscountPercent,
      monthlyDiscountPercent: row.monthlyDiscountPercent,
      weeklyDiscountMinNights: extras.weeklyDiscountMinNights,
      monthlyDiscountMinNights: extras.monthlyDiscountMinNights,
      newListingPromoPercent: extras.newListingPromoPercent,

      instantBook: row.instantBook,
      minNights: row.minNights,
      maxNights: row.maxNights,
      cancellationPolicy: row.cancellationPolicy,
      cancellationRule: extras.cancellationRule,
      checkInStartTime: row.checkInStartTime,
      checkInEndTime: row.checkInEndTime,
      checkOutTime: row.checkOutTime,
      petsAllowed: row.petsAllowed,
      smokingAllowed: row.smokingAllowed,
      eventsAllowed: row.eventsAllowed,
      additionalRules: row.additionalRules,

      ratingAvg: row.ratingAvg,
      reviewCount: row.reviewCount,
      host: {
        id: row.host.id,
        firstName: row.host.firstName,
        bio: row.host.bio,
        avatarUrl: row.host.avatarKey ? this.url(row.host.avatarKey) : null,
        identityVerified: row.host.identityVerifiedAt !== null,
        isSuperhost: row.host.isSuperhost,
        joinedAt: row.host.createdAt.toISOString(),
        ...extras.hostResponse,
      },
      publishedAt: required(row.publishedAt, 'publishedAt').toISOString(),
    };
  }
}

type AmenityRow = PublicListingRow['amenities'][number]['amenity'];

/** Gom tiện nghi theo nhóm, theo thứ tự admin sắp xếp */
function groupAmenities(amenities: AmenityRow[]): AmenityGroupDto[] {
  const groups = new Map<string, { position: number; dto: AmenityGroupDto; items: AmenityRow[] }>();
  for (const amenity of amenities) {
    const group = groups.get(amenity.group.key) ?? {
      position: amenity.group.position,
      dto: { key: amenity.group.key, name: amenity.group.name as Record<string, string>, amenities: [] },
      items: [],
    };
    group.items.push(amenity);
    groups.set(amenity.group.key, group);
  }
  return [...groups.values()]
    .sort((a, b) => a.position - b.position)
    .map(({ dto, items }) => ({
      ...dto,
      amenities: items
        .sort((a, b) => a.position - b.position)
        .map((amenity) => ({
          id: amenity.id,
          key: amenity.key,
          name: amenity.name as Record<string, string>,
          icon: amenity.icon,
        })),
    }));
}
