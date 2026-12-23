import { PasswordHasher } from '@nestjs/authentication';
import { InMemoryMailTransport } from '@nestjs/mail';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Storage } from '@nestjs/storage';
import {
  ErrorCode,
  LISTING_PHOTOS_MIN,
  todayInVietnam,
  type AdminIdentityDetail,
  type AmenityGroupDto,
  type ImageUploadTicket,
  type ListingCalendar,
  type ListingDetail,
  type MyIdentityVerification,
  type NotificationDto,
  type Paginated,
} from '@beeana/shared';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { NoticeMail } from '../src/mail/notice.mail.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { SETTING_DEFAULTS } from '../src/settings/setting-defaults.js';
import { PRIVATE_DISK, PUBLIC_DISK } from '../src/storage/storage.config.js';
import { createTestApp, uniqueEmail } from './helpers.js';

const PASSWORD = 'mat-khau-dung-1';
/** Ảnh PNG 1×1 */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

/** Ngày cách hôm nay (giờ Việt Nam) `offset` ngày, dạng "YYYY-MM-DD" */
function day(offset: number) {
  const today = new Date(`${todayInVietnam()}T00:00:00Z`);
  return new Date(today.getTime() + offset * 86_400_000).toISOString().slice(0, 10);
}

describe('Listings & identity verification (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const mailbox = new InMemoryMailTransport();
  const userIds: string[] = [];
  let amenityIds: string[] = [];

  beforeAll(async () => {
    app = await createTestApp({ mailbox });
    prisma = app.get(PrismaService);
    const res = await http().get('/amenities').expect(200);
    amenityIds = (res.body as AmenityGroupDto[])
      // Nhóm e2e_* là của test khác chạy song song (fixtures.ts), bị xóa khi test đó xong
      .filter((group) => !group.key.startsWith('e2e_'))
      .flatMap((group) => group.amenities.slice(0, 1).map((amenity) => amenity.id));
  });

  afterAll(async () => {
    const storage = app.get(Storage);
    const listings = await prisma.listing.findMany({
      where: { hostId: { in: userIds } },
      include: { photos: true },
    });
    const listingIds = listings.map((listing) => listing.id);
    await Promise.all(
      listings.flatMap((listing) =>
        listing.photos.map((photo) => storage.disk(PUBLIC_DISK).delete(photo.objectKey)),
      ),
    );
    const verifications = await prisma.identityVerification.findMany({
      where: { userId: { in: userIds } },
    });
    await Promise.all(
      verifications.flatMap((v) =>
        [v.frontImageKey, v.backImageKey, v.selfieImageKey]
          .filter((key): key is string => key !== null)
          .map((key) => storage.disk(PRIVATE_DISK).delete(key)),
      ),
    );
    const entityIds = [...userIds, ...listingIds, ...verifications.map((v) => v.id)];
    await prisma.auditLog.deleteMany({ where: { entityId: { in: entityIds } } });
    await prisma.booking.deleteMany({ where: { listingId: { in: listingIds } } });
    await prisma.listing.deleteMany({ where: { id: { in: listingIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  /** Thông báo của một user, mới nhất trước */
  async function notificationsOf(cookie: string): Promise<NotificationDto[]> {
    const res = await http().get('/notifications').set('Cookie', cookie).expect(200);
    return (res.body as Paginated<NotificationDto>).items;
  }

  async function createUser(
    label: string,
    options: { role?: 'ADMIN'; emailVerified?: boolean; identityVerified?: boolean } = {},
  ) {
    const email = uniqueEmail(label);
    const user = await prisma.user.create({
      data: {
        email,
        emailVerifiedAt: options.emailVerified === false ? null : new Date(),
        identityVerifiedAt: options.identityVerified ? new Date() : null,
        passwordHash: await app.get(PasswordHasher).hash(PASSWORD),
        firstName: 'An',
        lastName: 'Nguyễn',
        role: options.role ?? 'USER',
      },
    });
    userIds.push(user.id);
    const res = await http().post('/auth/sign-in').send({ email, password: PASSWORD }).expect(200);
    const header = res.headers['set-cookie'] as unknown as string[];
    const cookie = header.find((value) => value.startsWith('__Host-sid='))!.split(';')[0];
    return { id: user.id, email, cookie };
  }

  async function putToSignedUrl(ticket: ImageUploadTicket) {
    const res = await fetch(ticket.url, { method: ticket.method, headers: ticket.headers, body: PNG });
    expect(res.status).toBe(200);
  }

  async function addPhoto(cookie: string, listingId: string): Promise<ListingDetail> {
    const ticket = await http()
      .post(`/host/listings/${listingId}/photos/uploads`)
      .set('Cookie', cookie)
      .send({ contentType: 'image/png', size: PNG.length })
      .expect(201);
    await putToSignedUrl(ticket.body as ImageUploadTicket);
    const res = await http()
      .post(`/host/listings/${listingId}/photos`)
      .set('Cookie', cookie)
      .send({ key: (ticket.body as ImageUploadTicket).key, width: 1, height: 1 })
      .expect(201);
    return res.body as ListingDetail;
  }

  /** Đi hết các bước của wizard với dữ liệu hợp lệ */
  async function completeListing(cookie: string, listingId: string): Promise<ListingDetail> {
    const steps: [string, object][] = [
      ['type', { propertyType: 'HOMESTAY', roomType: 'ENTIRE_PLACE' }],
      [
        'location',
        {
          formattedAddress: '12 Nguyễn Thái Học, Minh An, Hội An, Quảng Nam',
          addressLine: '12 Nguyễn Thái Học',
          ward: 'Minh An',
          district: null,
          province: 'Quảng Nam',
          countryCode: 'vn',
          latitude: 15.8771,
          longitude: 108.3268,
        },
      ],
      [
        'capacity',
        {
          maxGuests: 4,
          bathrooms: 1.5,
          rooms: [
            { type: 'BEDROOM', beds: [{ type: 'QUEEN', quantity: 1 }] },
            { type: 'BEDROOM', name: 'Phòng 2', beds: [{ type: 'SINGLE', quantity: 2 }] },
            { type: 'LIVING_ROOM', beds: [] },
          ],
        },
      ],
      ['amenities', { amenityIds }],
    ];
    for (const [step, body] of steps) {
      await http()
        .patch(`/host/listings/${listingId}/${step}`)
        .set('Cookie', cookie)
        .send(body)
        .expect(200);
    }
    for (let i = 0; i < LISTING_PHOTOS_MIN; i++) {
      await addPhoto(cookie, listingId);
    }
    const rest: [string, object][] = [
      ['description', { title: 'Nhà cổ phố Hội', description: 'Ngôi nhà gỗ giữa phố cổ.' }],
      [
        'pricing',
        {
          basePrice: 1_200_000,
          weeklyDiscountPercent: 10,
          monthlyDiscountPercent: null,
          newListingPromoEnabled: true,
        },
      ],
      [
        'booking',
        { instantBook: true, instantBookRequiresGoodTrackRecord: true, minNights: 1, maxNights: 30 },
      ],
      [
        'rules',
        {
          cancellationPolicy: 'MODERATE',
          checkInStartTime: '14:00',
          checkInEndTime: null,
          checkOutTime: '11:00',
          petsAllowed: false,
          smokingAllowed: false,
          eventsAllowed: false,
          additionalRules: '',
        },
      ],
    ];
    let detail: ListingDetail | undefined;
    for (const [step, body] of rest) {
      const res = await http()
        .patch(`/host/listings/${listingId}/${step}`)
        .set('Cookie', cookie)
        .send(body)
        .expect(200);
      detail = res.body as ListingDetail;
    }
    return detail!;
  }

  async function createListing(cookie: string): Promise<ListingDetail> {
    const res = await http().post('/host/listings').set('Cookie', cookie).expect(201);
    return res.body as ListingDetail;
  }

  /** Tạo listing đầy đủ và gửi duyệt */
  async function submittedListing(cookie: string): Promise<string> {
    const { id } = await createListing(cookie);
    await completeListing(cookie, id);
    await http().post(`/host/listings/${id}/submit`).set('Cookie', cookie).expect(200);
    return id;
  }

  async function submitIdentity(cookie: string, extra: object = {}) {
    const keys: Record<string, string> = {};
    for (const kind of ['front', 'back', 'selfie']) {
      const res = await http()
        .post('/me/identity-verification/uploads')
        .set('Cookie', cookie)
        .send({ kind, contentType: 'image/png', size: PNG.length })
        .expect(201);
      await putToSignedUrl(res.body as ImageUploadTicket);
      keys[kind] = (res.body as ImageUploadTicket).key;
    }
    return http()
      .post('/me/identity-verification')
      .set('Cookie', cookie)
      .send({
        documentType: 'NATIONAL_ID',
        frontImageKey: keys.front,
        backImageKey: keys.back,
        selfieImageKey: keys.selfie,
        legalFullName: 'Nguyễn Văn An',
        dateOfBirth: '1995-04-12',
        ...extra,
      });
  }

  describe('wizard', () => {
    it('saves each step as a draft and computes what is still missing', async () => {
      const host = await createUser('host-wizard');
      const draft = await createListing(host.cookie);
      expect(draft.status).toBe('DRAFT');
      expect(draft.missingSteps).toEqual([
        'type',
        'location',
        'capacity',
        'amenities',
        'photos',
        'description',
        'pricing',
        'booking',
        'rules',
      ]);

      const early = await http()
        .post(`/host/listings/${draft.id}/submit`)
        .set('Cookie', host.cookie)
        .expect(400);
      expect(early.body.error.code).toBe(ErrorCode.LISTING_INCOMPLETE);
      expect(early.body.error.issues).toHaveLength(9);

      const detail = await completeListing(host.cookie, draft.id);
      expect(detail.missingSteps).toEqual([]);
      expect(detail.lastCompletedStep).toBe(9);
      expect(detail.bedrooms).toBe(2);
      expect(detail.beds).toBe(3);
      expect(detail.location?.countryCode).toBe('VN');
      expect(detail.additionalRules).toBeNull();
      expect(detail.photos.map((photo) => photo.position)).toEqual([0, 1, 2, 3, 4]);

      // Vị trí công khai được làm lệch và không đổi khi lưu lại cùng tọa độ
      const before = await prisma.listing.findUniqueOrThrow({ where: { id: draft.id } });
      expect(before.approxLatitude).not.toBeNull();
      expect(before.approxLatitude).not.toBe(before.latitude);
      await http()
        .patch(`/host/listings/${draft.id}/location`)
        .set('Cookie', host.cookie)
        .send({
          formattedAddress: '12 Nguyễn Thái Học, Hội An',
          addressLine: '12 Nguyễn Thái Học',
          ward: null,
          district: null,
          province: 'Quảng Nam',
          countryCode: 'VN',
          latitude: 15.8771,
          longitude: 108.3268,
        })
        .expect(200);
      const after = await prisma.listing.findUniqueOrThrow({ where: { id: draft.id } });
      expect(after.approxLatitude).toBe(before.approxLatitude);
    });

    it('validates input and hides other hosts’ listings', async () => {
      const host = await createUser('host-validate');
      const other = await createUser('host-other');
      const { id } = await createListing(host.cookie);

      const invalid = await http()
        .patch(`/host/listings/${id}/booking`)
        .set('Cookie', host.cookie)
        .send({ instantBook: false, instantBookRequiresGoodTrackRecord: false, minNights: 5, maxNights: 2 })
        .expect(400);
      expect(invalid.body.error.issues).toEqual([{ path: 'minNights', message: 'minNightsAboveMax' }]);

      await http().get(`/host/listings/${id}`).set('Cookie', other.cookie).expect(404);
      await http()
        .patch(`/host/listings/${id}/type`)
        .set('Cookie', other.cookie)
        .send({ propertyType: 'HOUSE', roomType: 'PRIVATE_ROOM' })
        .expect(404);
      await http().get(`/host/listings/${id}`).expect(401);
    });

    it('reorders photos, enforces the minimum once approved, and deletes drafts', async () => {
      const host = await createUser('host-photos', { identityVerified: true });
      const admin = await createUser('admin-photos', { role: 'ADMIN' });
      const id = await submittedListing(host.cookie);
      await http().post(`/admin/listings/${id}/approve`).set('Cookie', admin.cookie).expect(200);

      const listing = (await http().get(`/host/listings/${id}`).set('Cookie', host.cookie)).body as ListingDetail;
      const reversed = listing.photos.map((photo) => photo.id).reverse();
      const reordered = await http()
        .put(`/host/listings/${id}/photos/order`)
        .set('Cookie', host.cookie)
        .send({ photoIds: reversed })
        .expect(200);
      expect((reordered.body as ListingDetail).photos.map((photo) => photo.id)).toEqual(reversed);

      await http()
        .put(`/host/listings/${id}/photos/order`)
        .set('Cookie', host.cookie)
        .send({ photoIds: reversed.slice(1) })
        .expect(400);

      const tooFew = await http()
        .delete(`/host/listings/${id}/photos/${reversed[0]}`)
        .set('Cookie', host.cookie)
        .expect(409);
      expect(tooFew.body.error.code).toBe(ErrorCode.LISTING_PHOTO_LIMIT);

      // Thêm một ảnh rồi xóa ảnh bìa: ảnh kế tiếp thành ảnh bìa
      await addPhoto(host.cookie, id);
      const afterDelete = await http()
        .delete(`/host/listings/${id}/photos/${reversed[0]}`)
        .set('Cookie', host.cookie)
        .expect(200);
      const photos = (afterDelete.body as ListingDetail).photos;
      expect(photos[0].id).toBe(reversed[1]);
      expect(photos.map((photo) => photo.position)).toEqual([0, 1, 2, 3, 4]);

      // Listing đã duyệt không xóa được; nháp thì được
      await http().delete(`/host/listings/${id}`).set('Cookie', host.cookie).expect(409);
      const draft = await createListing(host.cookie);
      await addPhoto(host.cookie, draft.id);
      await http().delete(`/host/listings/${draft.id}`).set('Cookie', host.cookie).expect(204);
      expect(await prisma.listing.count({ where: { id: draft.id } })).toBe(0);
    });
  });

  describe('moderation and publishing', () => {
    it('publishes once both the listing and the identity are approved: listing first', async () => {
      const host = await createUser('host-order-1');
      const admin = await createUser('admin-order-1', { role: 'ADMIN' });
      const id = await submittedListing(host.cookie);

      const locked = await http()
        .patch(`/host/listings/${id}/description`)
        .set('Cookie', host.cookie)
        .send({ title: 'Sửa khi chờ duyệt', description: 'Không được' })
        .expect(409);
      expect(locked.body.error.code).toBe(ErrorCode.LISTING_NOT_EDITABLE);

      await http().get('/admin/listings').set('Cookie', host.cookie).expect(403);
      const queue = await http().get('/admin/listings?limit=100').set('Cookie', admin.cookie).expect(200);
      expect(queue.body.items.map((item: { id: string }) => item.id)).toContain(id);

      const approved = await http()
        .post(`/admin/listings/${id}/approve`)
        .set('Cookie', admin.cookie)
        .expect(200);
      expect(approved.body.status).toBe('APPROVED');
      expect(approved.body.host.identityVerified).toBe(false);
      const [listingApproved] = await notificationsOf(host.cookie);
      expect(listingApproved).toMatchObject({
        type: 'LISTING_APPROVED',
        data: { listingId: id, listingTitle: approved.body.title },
        readAt: null,
      });
      const approvedMail = mailbox.assertSent({ to: host.email, mail: NoticeMail });
      expect(approvedMail.link('/vi/account/identity-verification')).toBeTruthy();

      // Hồ sơ danh tính
      const submitted = await submitIdentity(host.cookie);
      expect(submitted.status).toBe(201);
      expect((submitted.body as MyIdentityVerification).status).toBe('PENDING');
      const again = await http()
        .post('/me/identity-verification/uploads')
        .set('Cookie', host.cookie)
        .send({ kind: 'front', contentType: 'image/png', size: PNG.length })
        .expect(409);
      expect(again.body.error.code).toBe(ErrorCode.IDENTITY_PENDING_EXISTS);

      const verification = await prisma.identityVerification.findFirstOrThrow({
        where: { userId: host.id },
      });
      await http()
        .get(`/admin/identity-verifications/${verification.id}`)
        .set('Cookie', host.cookie)
        .expect(403);
      const detail = await http()
        .get(`/admin/identity-verifications/${verification.id}`)
        .set('Cookie', admin.cookie)
        .expect(200);
      const body = detail.body as AdminIdentityDetail;
      expect(body.legalFullName).toBe('Nguyễn Văn An');
      expect(body.dateOfBirth).toBe('1995-04-12');
      const image = await fetch(body.images.front);
      expect(image.status).toBe(200);
      expect(Buffer.from(await image.arrayBuffer()).equals(PNG)).toBe(true);
      const viewed = await prisma.auditLog.findMany({
        where: { entityId: verification.id, action: 'identity.document.viewed' },
      });
      expect(viewed).toHaveLength(1);
      expect(viewed[0].ipAddress).toBeTruthy();

      await http()
        .post(`/admin/identity-verifications/${verification.id}/approve`)
        .set('Cookie', admin.cookie)
        .expect(200);
      const published = await prisma.listing.findUniqueOrThrow({ where: { id } });
      expect(published.status).toBe('PUBLISHED');
      expect(published.publishedAt).not.toBeNull();
      expect(
        await prisma.auditLog.count({ where: { entityId: id, action: 'listing.published' } }),
      ).toBe(1);
      const [identityVerified] = await notificationsOf(host.cookie);
      expect(identityVerified).toMatchObject({
        type: 'IDENTITY_VERIFIED',
        data: { resume: null, publishedListings: 1 },
      });
      const verifiedMail = mailbox.assertSent({ to: host.email, subject: 'Danh tính của bạn đã được xác minh' });
      expect(verifiedMail.link('/vi/host/listings')).toBeTruthy();

      const mine = await http().get('/me/identity-verification').set('Cookie', host.cookie).expect(200);
      expect(mine.body).toMatchObject({ status: 'VERIFIED', verified: true });
      const conflict = await http()
        .post(`/admin/identity-verifications/${verification.id}/approve`)
        .set('Cookie', admin.cookie)
        .expect(409);
      expect(conflict.body.error.code).toBe(ErrorCode.IDENTITY_STATUS_CONFLICT);
    });

    it('publishes once both are approved: identity first', async () => {
      const host = await createUser('host-order-2');
      const admin = await createUser('admin-order-2', { role: 'ADMIN' });
      expect((await submitIdentity(host.cookie)).status).toBe(201);
      const verification = await prisma.identityVerification.findFirstOrThrow({
        where: { userId: host.id },
      });
      await http()
        .post(`/admin/identity-verifications/${verification.id}/approve`)
        .set('Cookie', admin.cookie)
        .expect(200);

      const id = await submittedListing(host.cookie);
      const approved = await http()
        .post(`/admin/listings/${id}/approve`)
        .set('Cookie', admin.cookie)
        .expect(200);
      expect(approved.body.status).toBe('PUBLISHED');
      expect(approved.body.history[0].action).toBe('listing.approved');
    });

    it('rejects with a reason, lets the host fix and resubmit, and requires a verified email', async () => {
      const unverified = await createUser('host-unverified', { emailVerified: false });
      const { id: draftId } = await createListing(unverified.cookie);
      const blocked = await http()
        .post(`/host/listings/${draftId}/submit`)
        .set('Cookie', unverified.cookie)
        .expect(403);
      expect(blocked.body.error.code).toBe(ErrorCode.EMAIL_NOT_VERIFIED);

      const host = await createUser('host-reject');
      const admin = await createUser('admin-reject', { role: 'ADMIN' });
      const id = await submittedListing(host.cookie);
      const rejected = await http()
        .post(`/admin/listings/${id}/reject`)
        .set('Cookie', admin.cookie)
        .send({ reason: 'Ảnh mờ' })
        .expect(200);
      expect(rejected.body).toMatchObject({ status: 'REJECTED', moderationReason: 'Ảnh mờ' });
      const [notice] = await notificationsOf(host.cookie);
      expect(notice).toMatchObject({ type: 'LISTING_REJECTED', data: { listingId: id, reason: 'Ảnh mờ' } });
      const mail = mailbox.assertSent({ to: host.email, subject: /^Chỗ ở chưa được duyệt/ });
      expect(mail.text).toContain('Lý do: Ảnh mờ');
      expect(mail.link(`/vi/host/listings/${id}/edit/review`)).toBeTruthy();

      await http()
        .patch(`/host/listings/${id}/description`)
        .set('Cookie', host.cookie)
        .send({ title: 'Nhà cổ phố Hội', description: 'Ảnh mới, rõ hơn.' })
        .expect(200);
      const resubmitted = await http()
        .post(`/host/listings/${id}/submit`)
        .set('Cookie', host.cookie)
        .expect(200);
      expect(resubmitted.body).toMatchObject({ status: 'PENDING_REVIEW', moderationReason: null });
    });

    it('unlists, relists, suspends and restores', async () => {
      const host = await createUser('host-unlist', { identityVerified: true });
      const admin = await createUser('admin-unlist', { role: 'ADMIN' });
      const id = await submittedListing(host.cookie);
      await http().post(`/admin/listings/${id}/approve`).set('Cookie', admin.cookie).expect(200);

      const unlisted = await http().post(`/host/listings/${id}/unlist`).set('Cookie', host.cookie).expect(200);
      expect(unlisted.body.status).toBe('UNLISTED');
      const relisted = await http().post(`/host/listings/${id}/relist`).set('Cookie', host.cookie).expect(200);
      expect(relisted.body.status).toBe('PUBLISHED');

      await http()
        .post(`/admin/listings/${id}/suspend`)
        .set('Cookie', admin.cookie)
        .send({ reason: 'Vi phạm nội quy' })
        .expect(200);
      await http().post(`/host/listings/${id}/relist`).set('Cookie', host.cookie).expect(409);
      await http()
        .patch(`/host/listings/${id}/type`)
        .set('Cookie', host.cookie)
        .send({ propertyType: 'HOUSE', roomType: 'ENTIRE_PLACE' })
        .expect(409);
      const restored = await http()
        .post(`/admin/listings/${id}/restore`)
        .set('Cookie', admin.cookie)
        .expect(200);
      expect(restored.body.status).toBe('PUBLISHED');
      expect((await notificationsOf(host.cookie)).map((notice) => notice.type)).toEqual([
        'LISTING_PUBLISHED',
        'LISTING_SUSPENDED',
        'LISTING_PUBLISHED',
      ]);

      const dashboard = await http().get('/admin/dashboard').set('Cookie', admin.cookie).expect(200);
      expect(dashboard.body.listings.published).toBeGreaterThan(0);
      await http().get('/admin/dashboard').set('Cookie', host.cookie).expect(403);
    });
  });

  describe('identity verification from a booking page', () => {
    it('links the result back to the stay the guest was booking', async () => {
      const host = await createUser('host-resume', { identityVerified: true });
      const admin = await createUser('admin-resume', { role: 'ADMIN' });
      const listingId = await submittedListing(host.cookie);
      const listing = await http()
        .post(`/admin/listings/${listingId}/approve`)
        .set('Cookie', admin.cookie)
        .expect(200);
      expect(listing.body.status).toBe('PUBLISHED');

      const guest = await createUser('guest-resume');
      const resumeStay = { listingId, checkIn: day(30), checkOut: day(32), guests: 2 };
      const invalid = await submitIdentity(guest.cookie, { resumeStay: { ...resumeStay, checkOut: day(29) } });
      expect(invalid.status).toBe(400);
      expect((await submitIdentity(guest.cookie, { resumeStay })).status).toBe(201);
      const first = await prisma.identityVerification.findFirstOrThrow({ where: { userId: guest.id } });
      expect(first.resumeStay).toEqual(resumeStay);

      await http()
        .post(`/admin/identity-verifications/${first.id}/reject`)
        .set('Cookie', admin.cookie)
        .send({ reason: 'Ảnh chân dung bị mờ' })
        .expect(200);
      const resume = { ...resumeStay, listingTitle: listing.body.title };
      const [rejected] = await notificationsOf(guest.cookie);
      expect(rejected).toMatchObject({
        type: 'IDENTITY_REJECTED',
        data: { reason: 'Ảnh chân dung bị mờ', resume },
      });
      const retry = mailbox
        .assertSent({ to: guest.email, subject: 'Hồ sơ xác minh danh tính chưa được duyệt' })
        .link('/vi/account/identity-verification');
      expect(Object.fromEntries(retry.searchParams)).toEqual({ ...resumeStay, guests: '2' });

      expect((await submitIdentity(guest.cookie, { resumeStay })).status).toBe(201);
      const second = await prisma.identityVerification.findFirstOrThrow({
        where: { userId: guest.id, status: 'PENDING' },
      });
      await http()
        .post(`/admin/identity-verifications/${second.id}/approve`)
        .set('Cookie', admin.cookie)
        .expect(200);
      const [verified] = await notificationsOf(guest.cookie);
      expect(verified).toMatchObject({ type: 'IDENTITY_VERIFIED', data: { resume, publishedListings: 0 } });
      const mail = mailbox.assertSent({ to: guest.email, subject: 'Danh tính của bạn đã được xác minh' });
      const link = mail.link(`/vi/book/${listingId}`);
      expect(Object.fromEntries(link.searchParams)).toEqual({
        checkIn: resumeStay.checkIn,
        checkOut: resumeStay.checkOut,
        guests: '2',
      });
      expect(mail.text).toContain(`tiếp tục đặt ${listing.body.title}`);
    });
  });

  describe('calendar', () => {
    it('blocks dates, sets prices, and refuses to block booked dates', async () => {
      const host = await createUser('host-calendar', { identityVerified: true });
      const guest = await createUser('guest-calendar');
      const admin = await createUser('admin-calendar', { role: 'ADMIN' });
      const id = await submittedListing(host.cookie);
      await http().post(`/admin/listings/${id}/approve`).set('Cookie', admin.cookie).expect(200);

      const calendarUrl = `/host/listings/${id}/calendar`;
      await http()
        .put(calendarUrl)
        .set('Cookie', host.cookie)
        .send({ from: day(10), to: day(12), isBlocked: true })
        .expect(200);
      const priced = await http()
        .put(calendarUrl)
        .set('Cookie', host.cookie)
        .send({ from: day(12), to: day(13), priceOverride: 1_500_000 })
        .expect(200);
      expect((priced.body as ListingCalendar).days).toEqual([
        { date: day(12), isBlocked: true, priceOverride: 1_500_000, booked: false },
        { date: day(13), isBlocked: false, priceOverride: 1_500_000, booked: false },
      ]);

      // Bỏ chặn ngày 10–12: ngày 10, 11 về mặc định nên không còn bản ghi
      await http()
        .put(calendarUrl)
        .set('Cookie', host.cookie)
        .send({ from: day(10), to: day(12), isBlocked: false })
        .expect(200);
      const month = await http()
        .get(`${calendarUrl}?from=${day(0)}&to=${day(30)}`)
        .set('Cookie', host.cookie)
        .expect(200);
      expect((month.body as ListingCalendar).days.map((d) => d.date)).toEqual([day(12), day(13)]);
      expect(await prisma.listingCalendarDay.count({ where: { listingId: id } })).toBe(2);

      // Booking giữ ngày 20–21 (trả phòng ngày 22)
      await prisma.booking.create({
        data: {
          code: `E2E${randomUUID().slice(0, 7).toUpperCase()}`,
          listingId: id,
          guestId: guest.id,
          hostId: host.id,
          status: 'CONFIRMED',
          instantBook: true,
          checkIn: new Date(`${day(20)}T00:00:00Z`),
          checkOut: new Date(`${day(22)}T00:00:00Z`),
          nights: 2,
          guestCount: 2,
          currency: 'VND',
          nightlyRates: [],
          subtotal: 2_400_000n,
          totalPrice: 2_400_000n,
          hostFeeBps: 1500,
          hostFeeAmount: 360_000n,
          hostPayout: 2_040_000n,
          cancellationPolicy: 'MODERATE',
          cancellationRule: SETTING_DEFAULTS['cancellation.policies'].MODERATE,
        },
      });
      const booked = await http()
        .put(calendarUrl)
        .set('Cookie', host.cookie)
        .send({ from: day(21), to: day(25), isBlocked: true })
        .expect(409);
      expect(booked.body.error.code).toBe(ErrorCode.CALENDAR_DATES_BOOKED);
      // Ngày trả phòng không bị giữ
      await http()
        .put(calendarUrl)
        .set('Cookie', host.cookie)
        .send({ from: day(22), to: day(23), isBlocked: true })
        .expect(200);
      const withBooking = await http()
        .get(`${calendarUrl}?from=${day(19)}&to=${day(23)}`)
        .set('Cookie', host.cookie)
        .expect(200);
      expect((withBooking.body as ListingCalendar).days).toEqual([
        { date: day(20), isBlocked: false, priceOverride: null, booked: true },
        { date: day(21), isBlocked: false, priceOverride: null, booked: true },
        { date: day(22), isBlocked: true, priceOverride: null, booked: false },
        { date: day(23), isBlocked: true, priceOverride: null, booked: false },
      ]);

      const past = await http()
        .put(calendarUrl)
        .set('Cookie', host.cookie)
        .send({ from: day(-1), to: day(1), isBlocked: true })
        .expect(400);
      expect(past.body.error.issues).toEqual([{ path: 'from', message: 'dateInPast' }]);
      await http()
        .get(`${calendarUrl}?from=${day(0)}&to=${day(400)}`)
        .set('Cookie', host.cookie)
        .expect(400);
    });
  });
});
