import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  ErrorCode,
  WISHLISTS_MAX,
  type SharedWishlist,
  type WishlistDetail,
  type WishlistShare,
  type WishlistSummary,
} from '@beeana/shared';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { GuestFixtures, PRIVATE_LISTING_KEYS, allKeys } from './fixtures.js';
import { createTestApp } from './helpers.js';

describe('Wishlists (e2e)', () => {
  let app: NestExpressApplication;
  let fx: GuestFixtures;
  let prisma: PrismaService;
  let owner: { id: string; cookie: string };
  let other: { id: string; cookie: string };
  const listings = {} as Record<'a' | 'b' | 'hidden', string>;

  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    fx = new GuestFixtures(app);
    prisma = app.get(PrismaService);
    const host = await fx.user('wishlist-host', { signIn: false });
    owner = await fx.user('wishlist-owner');
    other = await fx.user('wishlist-other');
    const position = { lat: 6.5, lng: 104.5 };
    listings.a = await fx.listing(host.id, position, { title: 'Nhà A' });
    listings.b = await fx.listing(host.id, position, { title: 'Nhà B' });
    listings.hidden = await fx.listing(host.id, position, { title: 'Nhà ẩn', status: 'UNLISTED' });
  });

  afterAll(async () => {
    await fx.cleanup();
    await app.close();
  });

  it('cần đăng nhập', async () => {
    await http().get('/wishlists').expect(401);
    await http().get('/wishlists/saved').expect(401);
  });

  it('tạo danh sách, lưu listing, tô tim và bỏ tim', async () => {
    const created = await http()
      .post('/wishlists')
      .set('Cookie', owner.cookie)
      .send({ name: '  Đà Lạt cuối tuần  ', listingId: listings.a })
      .expect(201);
    const first = created.body as WishlistSummary;
    expect(first).toMatchObject({ name: 'Đà Lạt cuối tuần', itemCount: 1, containsListing: true, shared: false });
    expect(first.coverPhotoUrl).toContain('.png');

    const empty = await http().post('/wishlists').set('Cookie', owner.cookie).send({ name: 'Biển' }).expect(201);
    const second = empty.body as WishlistSummary;
    expect(second.itemCount).toBe(0);

    // Lưu B vào cả hai danh sách; lưu lại lần nữa không lỗi
    for (const id of [first.id, second.id, second.id]) {
      await http().put(`/wishlists/${id}/items/${listings.b}`).set('Cookie', owner.cookie).expect(204);
    }
    const list = await http().get(`/wishlists?listingId=${listings.a}`).set('Cookie', owner.cookie).expect(200);
    const summaries = list.body as WishlistSummary[];
    // Danh sách vừa sửa lên đầu
    expect(summaries.map((s) => [s.id, s.itemCount, s.containsListing])).toEqual([
      [second.id, 1, false],
      [first.id, 2, true],
    ]);

    const saved = await http().get('/wishlists/saved').set('Cookie', owner.cookie).expect(200);
    expect(new Set(saved.body as string[])).toEqual(new Set([listings.a, listings.b]));

    const detail = await http().get(`/wishlists/${first.id}`).set('Cookie', owner.cookie).expect(200);
    expect((detail.body as WishlistDetail).items.map((item) => item.id)).toEqual([listings.b, listings.a]);

    // Bỏ tim B: gỡ khỏi mọi danh sách
    await http().delete(`/wishlists/saved/${listings.b}`).set('Cookie', owner.cookie).expect(204);
    const after = await http().get('/wishlists/saved').set('Cookie', owner.cookie).expect(200);
    expect(after.body).toEqual([listings.a]);

    await http().delete(`/wishlists/${first.id}/items/${listings.a}`).set('Cookie', owner.cookie).expect(204);
    const none = await http().get('/wishlists/saved').set('Cookie', owner.cookie).expect(200);
    expect(none.body).toEqual([]);
  });

  it('đổi tên, xóa; danh sách của người khác trả 404', async () => {
    const res = await http().post('/wishlists').set('Cookie', owner.cookie).send({ name: 'Tạm' }).expect(201);
    const id = (res.body as WishlistSummary).id;

    await http().patch(`/wishlists/${id}`).set('Cookie', owner.cookie).send({ name: ' ' }).expect(400);
    const renamed = await http().patch(`/wishlists/${id}`).set('Cookie', owner.cookie).send({ name: 'Hè 2027' }).expect(200);
    expect((renamed.body as WishlistDetail).name).toBe('Hè 2027');

    await http().get(`/wishlists/${id}`).set('Cookie', other.cookie).expect(404);
    await http().patch(`/wishlists/${id}`).set('Cookie', other.cookie).send({ name: 'X' }).expect(404);
    await http().put(`/wishlists/${id}/items/${listings.a}`).set('Cookie', other.cookie).expect(404);
    await http().post(`/wishlists/${id}/share`).set('Cookie', other.cookie).expect(404);
    await http().delete(`/wishlists/${id}`).set('Cookie', other.cookie).expect(404);

    await http().delete(`/wishlists/${id}`).set('Cookie', owner.cookie).expect(204);
    await http().get(`/wishlists/${id}`).set('Cookie', owner.cookie).expect(404);
  });

  it('không lưu được listing không công khai; listing bị ẩn sau khi lưu thì biến khỏi danh sách', async () => {
    const res = await http().post('/wishlists').set('Cookie', owner.cookie).send({ name: 'Ẩn' }).expect(201);
    const id = (res.body as WishlistSummary).id;
    await http().put(`/wishlists/${id}/items/${listings.hidden}`).set('Cookie', owner.cookie).expect(404);
    await http().put(`/wishlists/${id}/items/${randomUUID()}`).set('Cookie', owner.cookie).expect(404);
    await http()
      .post('/wishlists')
      .set('Cookie', owner.cookie)
      .send({ name: 'Ẩn 2', listingId: listings.hidden })
      .expect(404);

    await http().put(`/wishlists/${id}/items/${listings.b}`).set('Cookie', owner.cookie).expect(204);
    await prisma.listing.update({ where: { id: listings.b }, data: { status: 'UNLISTED' } });
    try {
      const detail = await http().get(`/wishlists/${id}`).set('Cookie', owner.cookie).expect(200);
      expect((detail.body as WishlistDetail).items).toEqual([]);
      const list = await http().get('/wishlists').set('Cookie', owner.cookie).expect(200);
      expect((list.body as WishlistSummary[]).find((s) => s.id === id)!.itemCount).toBe(0);
    } finally {
      await prisma.listing.update({ where: { id: listings.b }, data: { status: 'PUBLISHED' } });
    }
  });

  it('chia sẻ bằng link xem được khi chưa đăng nhập; tắt chia sẻ thì link hết hiệu lực', async () => {
    const res = await http()
      .post('/wishlists')
      .set('Cookie', owner.cookie)
      .send({ name: 'Chia sẻ', listingId: listings.a })
      .expect(201);
    const id = (res.body as WishlistSummary).id;

    const shared = await http().post(`/wishlists/${id}/share`).set('Cookie', owner.cookie).expect(200);
    const { shareToken } = shared.body as WishlistShare;
    expect(shareToken).toMatch(/^[A-Za-z0-9_-]{32}$/);
    const again = await http().post(`/wishlists/${id}/share`).set('Cookie', owner.cookie).expect(200);
    expect((again.body as WishlistShare).shareToken).toBe(shareToken);

    const view = await http().get(`/shared-wishlists/${shareToken}`).expect(200);
    const body = view.body as SharedWishlist;
    expect(body).toMatchObject({ name: 'Chia sẻ', ownerFirstName: 'Lan' });
    expect(body.items.map((item) => item.id)).toEqual([listings.a]);
    const keys = allKeys(body);
    for (const key of [...PRIVATE_LISTING_KEYS, 'userId', 'shareToken']) {
      expect(keys.has(key), key).toBe(false);
    }

    await http().delete(`/wishlists/${id}/share`).set('Cookie', owner.cookie).expect(204);
    await http().get(`/shared-wishlists/${shareToken}`).expect(404);
    await http().get('/shared-wishlists/not-a-token').expect(404);

    // Chủ danh sách bị khóa: link không còn xem được
    const reshared = await http().post(`/wishlists/${id}/share`).set('Cookie', owner.cookie).expect(200);
    const token = (reshared.body as WishlistShare).shareToken;
    expect(token).not.toBe(shareToken);
    await prisma.user.update({ where: { id: owner.id }, data: { status: 'SUSPENDED' } });
    try {
      await http().get(`/shared-wishlists/${token}`).expect(404);
    } finally {
      await prisma.user.update({ where: { id: owner.id }, data: { status: 'ACTIVE' } });
    }
  });

  it(`tối đa ${WISHLISTS_MAX} danh sách`, async () => {
    const existing = await prisma.wishlist.count({ where: { userId: other.id } });
    await prisma.wishlist.createMany({
      data: Array.from({ length: WISHLISTS_MAX - existing }, (_, i) => ({ userId: other.id, name: `DS ${i}` })),
    });
    const res = await http().post('/wishlists').set('Cookie', other.cookie).send({ name: 'Thêm' }).expect(409);
    expect(res.body.error.code).toBe(ErrorCode.WISHLIST_LIMIT);
  });
});
