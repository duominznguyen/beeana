import { Injectable } from '@nestjs/common';
import {
  toDay,
  type BookingHouseRules,
  type BookingListingSummary,
  type BookingMoney,
  type BookingPrice,
  type NightlyRate,
  type PublicProfile,
  type ReservationListItem,
  type TripAddress,
} from '@beeana/shared';
import type { Booking, Payment, Prisma, Refund } from '../generated/prisma/client.js';
import { PublicListingMapper } from '../listings/public-listing.mapper.js';
import { stayInstants } from './stay-times.js';

/*
 * Dữ liệu booking trả về cho khách, host và admin. Địa chỉ chính xác chọn riêng (addressSelect)
 * và chỉ đưa ra khi booking đã xác nhận.
 */

export const bookingListingSelect = {
  id: true,
  title: true,
  propertyType: true,
  roomType: true,
  ward: true,
  province: true,
  ratingAvg: true,
  reviewCount: true,
  timezone: true,
  checkInStartTime: true,
  checkInEndTime: true,
  checkOutTime: true,
  petsAllowed: true,
  smokingAllowed: true,
  eventsAllowed: true,
  additionalRules: true,
  photos: { orderBy: { position: 'asc' }, take: 1, select: { objectKey: true } },
} satisfies Prisma.ListingSelect;

export type BookingListingRow = Prisma.ListingGetPayload<{ select: typeof bookingListingSelect }>;

export const addressSelect = {
  formattedAddress: true,
  addressLine: true,
  ward: true,
  district: true,
  province: true,
  latitude: true,
  longitude: true,
  checkInInstructions: true,
} satisfies Prisma.ListingSelect;

export type AddressRow = Prisma.ListingGetPayload<{ select: typeof addressSelect }>;

export const profileSelect = {
  id: true,
  firstName: true,
  bio: true,
  avatarKey: true,
  identityVerifiedAt: true,
  isSuperhost: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

export type ProfileRow = Prisma.UserGetPayload<{ select: typeof profileSelect }>;

export type PaymentWithRefunds = Payment & { refunds: Refund[] };

/** Dữ liệu một dòng trong danh sách đặt phòng của host (H4, trang Hôm nay) */
export const reservationListInclude = {
  listing: {
    select: {
      id: true,
      title: true,
      photos: { orderBy: { position: 'asc' }, take: 1, select: { objectKey: true } },
    },
  },
  guest: { select: { id: true, firstName: true, avatarKey: true, identityVerifiedAt: true } },
} satisfies Prisma.BookingInclude;

export type ReservationListRow = Prisma.BookingGetPayload<{ include: typeof reservationListInclude }>;

@Injectable()
export class BookingMapper {
  constructor(private readonly listings: PublicListingMapper) {}

  url(key: string | null | undefined): string | null {
    return key ? this.listings.url(key) : null;
  }

  coverUrl(row: { photos: { objectKey: string }[] }): string | null {
    return this.url(row.photos[0]?.objectKey);
  }

  listingSummary(row: BookingListingRow): BookingListingSummary {
    // Listing đã nhận booking thì đã qua đủ các bước của wizard
    return {
      id: row.id,
      title: row.title ?? '',
      propertyType: row.propertyType!,
      roomType: row.roomType!,
      ward: row.ward,
      province: row.province ?? '',
      coverPhotoUrl: this.coverUrl(row),
      ratingAvg: row.ratingAvg,
      reviewCount: row.reviewCount,
    };
  }

  houseRules(row: BookingListingRow): BookingHouseRules {
    return {
      checkInStartTime: row.checkInStartTime,
      checkInEndTime: row.checkInEndTime,
      checkOutTime: row.checkOutTime,
      petsAllowed: row.petsAllowed,
      smokingAllowed: row.smokingAllowed,
      eventsAllowed: row.eventsAllowed,
      additionalRules: row.additionalRules,
    };
  }

  profile(user: ProfileRow): PublicProfile {
    return {
      id: user.id,
      firstName: user.firstName,
      bio: user.bio,
      avatarUrl: this.url(user.avatarKey),
      identityVerified: user.identityVerifiedAt !== null,
      isSuperhost: user.isSuperhost,
      joinedAt: user.createdAt.toISOString(),
    };
  }

  reservationListItem(row: ReservationListRow): ReservationListItem {
    return {
      id: row.id,
      code: row.code,
      status: row.status,
      instantBook: row.instantBook,
      checkIn: toDay(row.checkIn),
      checkOut: toDay(row.checkOut),
      nights: row.nights,
      guestCount: row.guestCount,
      currency: row.currency,
      totalPrice: Number(row.totalPrice),
      hostPayout: Number(row.hostPayout),
      listing: {
        id: row.listing.id,
        title: row.listing.title ?? '',
        coverPhotoUrl: this.coverUrl(row.listing),
      },
      guest: {
        id: row.guest.id,
        firstName: row.guest.firstName,
        avatarUrl: this.url(row.guest.avatarKey),
        identityVerified: row.guest.identityVerifiedAt !== null,
      },
      expiresAt: row.status === 'PENDING_HOST_APPROVAL' ? (row.expiresAt?.toISOString() ?? null) : null,
      // Danh sách của host chỉ gồm booking khách đã gửi
      submittedAt: (row.submittedAt ?? row.createdAt).toISOString(),
    };
  }

  address(row: AddressRow): TripAddress {
    return {
      formattedAddress: row.formattedAddress ?? '',
      addressLine: row.addressLine ?? '',
      ward: row.ward,
      district: row.district,
      province: row.province ?? '',
      position: { lat: row.latitude ?? 0, lng: row.longitude ?? 0 },
      checkInInstructions: row.checkInInstructions,
    };
  }
}

export function bookingPrice(booking: Booking): BookingPrice {
  return {
    currency: booking.currency,
    nights: booking.nights,
    nightlyRates: booking.nightlyRates as unknown as NightlyRate[],
    subtotal: Number(booking.subtotal),
    discount: booking.discountType
      ? {
          type: booking.discountType,
          percent: booking.discountPercent ?? 0,
          amount: Number(booking.discountAmount),
        }
      : null,
    total: Number(booking.totalPrice),
    refundAmount: Number(booking.refundAmount),
  };
}

/** Tiền đã thu, đang giữ và đã hoàn của các lần thanh toán */
export function bookingMoney(payments: PaymentWithRefunds[]): BookingMoney {
  let paid = 0;
  let held = 0;
  let refunded = 0;
  for (const payment of payments) {
    if (payment.status === 'CAPTURED') {
      paid += Number(payment.amount);
    } else if (payment.status === 'AUTHORIZED') {
      held += Number(payment.amount);
    }
    for (const refund of payment.refunds) {
      if (refund.status === 'SUCCEEDED') {
        refunded += Number(refund.amount);
      }
    }
  }
  return { paid, held, refunded };
}

/** Giờ nhận/trả phòng của booking theo giờ địa phương của listing */
export function bookingInstants(
  booking: Pick<Booking, 'checkIn' | 'checkOut'>,
  listing: { timezone: string; checkInStartTime: string | null; checkOutTime: string | null },
) {
  return stayInstants(listing, toDay(booking.checkIn), toDay(booking.checkOut));
}

/** Giá đêm đầu trước giảm giá (phần không hoàn của Flexible khi hủy sát ngày) */
export function firstNightPrice(booking: Booking): number {
  const rates = booking.nightlyRates as unknown as NightlyRate[];
  return rates[0]?.price ?? 0;
}
