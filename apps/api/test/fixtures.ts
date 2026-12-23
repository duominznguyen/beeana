import { PasswordHasher } from '@nestjs/authentication';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { todayInVietnam, addDays, toDate } from '@beeana/shared';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { Prisma } from '../src/generated/prisma/client.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { SETTING_DEFAULTS } from '../src/settings/setting-defaults.js';
import { uniqueEmail } from './helpers.js';

/*
 * Dữ liệu cho test e2e phía khách (tìm kiếm, wishlist). Listing được tạo thẳng bằng Prisma ở trạng
 * thái đã xuất bản, nhanh hơn và kiểm soát được hơn đi qua wizard. Database dev dùng chung, nên mọi
 * thứ tạo ra được ghi lại để dọn sau khi test xong.
 */

const PASSWORD = 'mat-khau-dung-1';

/** Ngày cách hôm nay (giờ Việt Nam) `offset` ngày */
export function day(offset: number): string {
  return addDays(todayInVietnam(), offset);
}

export class GuestFixtures {
  readonly userIds: string[] = [];
  readonly listingIds: string[] = [];
  readonly amenityIds: string[] = [];
  readonly groupIds: string[] = [];
  /** Chuỗi ngắn riêng cho lần chạy này, để key tiện nghi không trùng giữa các lần chạy */
  readonly run = randomUUID().replaceAll('-', '').slice(0, 10);

  constructor(private readonly app: NestExpressApplication) {}

  private get prisma() {
    return this.app.get(PrismaService);
  }

  async user(
    label: string,
    options: {
      emailVerified?: boolean;
      identityVerified?: boolean;
      superhost?: boolean;
      role?: 'ADMIN';
      signIn?: boolean;
      firstName?: string;
    } = {},
  ): Promise<{ id: string; email: string; cookie: string }> {
    const email = uniqueEmail(label);
    const user = await this.prisma.user.create({
      data: {
        email,
        emailVerifiedAt: options.emailVerified === false ? null : new Date(),
        identityVerifiedAt: options.identityVerified === false ? null : new Date(),
        isSuperhost: options.superhost ?? false,
        role: options.role ?? 'USER',
        passwordHash: await this.app.get(PasswordHasher).hash(PASSWORD),
        firstName: options.firstName ?? 'Lan',
        lastName: 'Trần',
      },
    });
    this.userIds.push(user.id);
    if (options.signIn === false) {
      return { id: user.id, email, cookie: '' };
    }
    return { id: user.id, email, cookie: await this.signIn(email) };
  }

  /** Đăng nhập (thêm một phiên mới), trả về cookie phiên để gửi kèm request */
  async signIn(email: string): Promise<string> {
    const res = await request(this.app.getHttpServer())
      .post('/auth/sign-in')
      .send({ email, password: PASSWORD })
      .expect(200);
    const header = res.headers['set-cookie'] as unknown as string[];
    return header.find((value) => value.startsWith('__Host-sid='))!.split(';')[0];
  }

  /** Một nhóm tiện nghi riêng cho lần chạy, trả về key của từng tiện nghi theo tên ngắn */
  async amenities(...names: string[]): Promise<Record<string, string>> {
    const group = await this.prisma.amenityGroup.create({
      data: { key: `e2e_${this.run}`, name: { vi: 'E2E', en: 'E2E' }, position: 999 },
    });
    this.groupIds.push(group.id);
    const keys: Record<string, string> = {};
    for (const [position, name] of names.entries()) {
      const amenity = await this.prisma.amenity.create({
        data: {
          key: `e2e_${name}_${this.run}`,
          groupId: group.id,
          name: { vi: name, en: name },
          icon: 'circle',
          position,
        },
      });
      this.amenityIds.push(amenity.id);
      keys[name] = amenity.key;
    }
    return keys;
  }

  /** Listing đã xuất bản, đủ mọi trường; `position` là vị trí thật, vị trí gần đúng lệch một chút */
  async listing(
    hostId: string,
    position: { lat: number; lng: number },
    data: Partial<Prisma.ListingUncheckedCreateInput> & { amenityKeys?: string[] } = {},
  ): Promise<string> {
    const { amenityKeys = [], ...fields } = data;
    const amenities = await this.prisma.amenity.findMany({
      where: { key: { in: amenityKeys } },
      select: { id: true },
    });
    const listing = await this.prisma.listing.create({
      data: {
        hostId,
        status: 'PUBLISHED',
        lastCompletedStep: 10,
        propertyType: 'HOUSE',
        roomType: 'ENTIRE_PLACE',
        osmPlaceId: 'N123456789',
        formattedAddress: '12 Đường Bí Mật, Phường Thử, Lâm Đồng',
        addressLine: '12 Đường Bí Mật',
        ward: 'Phường Thử',
        province: 'Lâm Đồng',
        countryCode: 'VN',
        postalCode: '66000',
        latitude: position.lat,
        longitude: position.lng,
        approxLatitude: position.lat + 0.002,
        approxLongitude: position.lng + 0.002,
        maxGuests: 4,
        bedrooms: 2,
        beds: 2,
        bathrooms: 1,
        title: 'Nhà thử nghiệm',
        description: 'Mô tả',
        basePrice: 1_000_000n,
        minNights: 1,
        maxNights: 30,
        cancellationPolicy: 'FLEXIBLE',
        checkInStartTime: '14:00',
        checkOutTime: '11:00',
        publishedAt: new Date(),
        ...fields,
        photos: {
          create: [0, 1].map((position) => ({
            objectKey: `e2e/${this.run}/${randomUUID()}.png`,
            position,
            width: 800,
            height: 600,
          })),
        },
        rooms: { create: [{ type: 'BEDROOM', position: 0, beds: { create: [{ type: 'QUEEN', quantity: 1 }] } }] },
        amenities: { create: amenities.map((amenity) => ({ amenityId: amenity.id })) },
      },
    });
    this.listingIds.push(listing.id);
    return listing.id;
  }

  /** Booking đã xác nhận giữ các đêm từ `checkIn` tới trước `checkOut` (không có lần thanh toán) */
  async booking(
    listingId: string,
    hostId: string,
    guestId: string,
    checkIn: string,
    checkOut: string,
    data: Partial<Prisma.BookingUncheckedCreateInput> = {},
  ): Promise<string> {
    const nights = Math.round((toDate(checkOut).getTime() - toDate(checkIn).getTime()) / 86_400_000);
    const booking = await this.prisma.booking.create({
      data: {
        code: `E2E${randomUUID().slice(0, 7).toUpperCase()}`,
        listingId,
        guestId,
        hostId,
        status: 'CONFIRMED',
        instantBook: true,
        checkIn: toDate(checkIn),
        checkOut: toDate(checkOut),
        nights,
        guestCount: 1,
        currency: 'VND',
        nightlyRates: [],
        subtotal: 1_000_000n,
        totalPrice: 1_000_000n,
        hostFeeBps: 1500,
        hostFeeAmount: 150_000n,
        hostPayout: 850_000n,
        cancellationPolicy: 'FLEXIBLE',
        cancellationRule: SETTING_DEFAULTS['cancellation.policies'][data.cancellationPolicy ?? 'FLEXIBLE'],
        submittedAt: new Date(),
        confirmedAt: new Date(),
        ...data,
      },
    });
    return booking.id;
  }

  async cleanup(): Promise<void> {
    const prisma = this.prisma;
    // Báo cáo chặn xóa người báo cáo; đối tượng bị báo cáo không có khóa ngoại
    await prisma.report.deleteMany({
      where: {
        OR: [
          { reporterId: { in: this.userIds } },
          { targetId: { in: [...this.userIds, ...this.listingIds] } },
        ],
      },
    });
    const bookings = await prisma.booking.findMany({
      where: { OR: [{ listingId: { in: this.listingIds } }, { guestId: { in: this.userIds } }] },
      select: { id: true },
    });
    const bookingIds = bookings.map((booking) => booking.id);
    await prisma.review.deleteMany({ where: { bookingId: { in: bookingIds } } });
    await prisma.payout.deleteMany({ where: { bookingId: { in: bookingIds } } });
    await prisma.refund.deleteMany({ where: { payment: { bookingId: { in: bookingIds } } } });
    await prisma.payment.deleteMany({ where: { bookingId: { in: bookingIds } } });
    await prisma.auditLog.deleteMany({ where: { entityType: 'Booking', entityId: { in: bookingIds } } });
    // Hội thoại chặn xóa listing và user; tin nhắn, lượt chờ trả lời xóa theo hội thoại
    await prisma.conversation.deleteMany({
      where: {
        OR: [
          { listingId: { in: this.listingIds } },
          { guestId: { in: this.userIds } },
          { hostId: { in: this.userIds } },
        ],
      },
    });
    await prisma.booking.deleteMany({ where: { id: { in: bookingIds } } });
    await prisma.wishlist.deleteMany({ where: { userId: { in: this.userIds } } });
    await prisma.listing.deleteMany({ where: { id: { in: this.listingIds } } });
    await prisma.amenity.deleteMany({ where: { id: { in: this.amenityIds } } });
    await prisma.amenityGroup.deleteMany({ where: { id: { in: this.groupIds } } });
    await prisma.auditLog.deleteMany({
      where: { OR: [{ entityId: { in: this.userIds } }, { actorId: { in: this.userIds } }] },
    });
    await prisma.user.deleteMany({ where: { id: { in: this.userIds } } });
  }
}

/** Các trường không bao giờ được có trong response công khai */
export const PRIVATE_LISTING_KEYS = [
  'latitude',
  'longitude',
  'addressLine',
  'formattedAddress',
  'postalCode',
  'osmPlaceId',
  'email',
  'lastName',
];

/** Duyệt mọi key trong một giá trị JSON */
export function allKeys(value: unknown, keys = new Set<string>()): Set<string> {
  if (Array.isArray(value)) {
    value.forEach((item) => allKeys(item, keys));
  } else if (value !== null && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      keys.add(key);
      allKeys(child, keys);
    }
  }
  return keys;
}
