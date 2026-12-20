import { toDay, type BookingNotificationData, type BookingNotificationType } from '@beeana/shared';
import type { Booking, Prisma } from '../generated/prisma/client.js';
import type { NotificationEvent } from '../notifications/notifications.service.js';

/** Phần cần đọc kèm booking để dựng thông báo */
export const notifiableInclude = {
  listing: { select: { title: true } },
  guest: { select: { firstName: true } },
  host: { select: { firstName: true } },
} satisfies Prisma.BookingInclude;

export type NotifiableBooking = Pick<
  Booking,
  'id' | 'code' | 'checkIn' | 'checkOut' | 'currency' | 'guestId' | 'hostId'
> & {
  listing: { title: string | null };
  guest: { firstName: string };
  host: { firstName: string };
};

/** Cùng một sự kiện gửi cho khách và/hoặc host; mỗi bên thấy tên của bên kia */
export function bookingEvents(
  booking: NotifiableBooking,
  type: BookingNotificationType,
  audiences: readonly ('guest' | 'host')[],
  extra: Partial<Omit<BookingNotificationData, 'audience'>> = {},
): NotificationEvent[] {
  return audiences.map((audience) => ({
    userId: audience === 'guest' ? booking.guestId : booking.hostId,
    type,
    data: {
      audience,
      bookingId: booking.id,
      code: booking.code,
      listingTitle: booking.listing.title ?? '',
      checkIn: toDay(booking.checkIn),
      checkOut: toDay(booking.checkOut),
      counterpartName: audience === 'guest' ? booking.host.firstName : booking.guest.firstName,
      ...extra,
    },
  }));
}
