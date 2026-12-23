import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  ErrorCode,
  type ListingAvailability,
  type PublicListingDetail,
  type SearchResult,
  type SitemapListing,
  type StayQuote,
} from '@beeana/shared';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { GuestFixtures, PRIVATE_LISTING_KEYS, allKeys, day } from './fixtures.js';
import { createTestApp } from './helpers.js';

describe('Guest search & listing detail (e2e)', () => {
  let app: NestExpressApplication;
  let fx: GuestFixtures;
  /** Một ô ngoài biển (vịnh Thái Lan), riêng cho lần chạy này */
  const base = {
    lat: Number((5 + Math.random() * 1.5).toFixed(4)),
    lng: Number((104 + Math.random() * 0.8).toFixed(4)),
  };
  const bbox = [base.lng - 0.05, base.lat - 0.05, base.lng + 0.05, base.lat + 0.05].join(',');
  const ids = {} as Record<'a' | 'b' | 'c' | 'd' | 'e' | 'f', string>;
  let amenity: Record<string, string>;

  const http = () => request(app.getHttpServer());

  async function search(query: string): Promise<SearchResult> {
    const res = await http().get(`/listings/search?bbox=${bbox}&${query}`).expect(200);
    return res.body as SearchResult;
  }
  const found = (result: SearchResult) => new Set(result.items.map((item) => item.id));

  beforeAll(async () => {
    app = await createTestApp();
    fx = new GuestFixtures(app);
    const prisma = app.get(PrismaService);
    amenity = await fx.amenities('pool', 'wifi');

    const host = await fx.user('search-host', { signIn: false });
    const superhost = await fx.user('search-superhost', { superhost: true, signIn: false });
    const suspended = await fx.user('search-suspended', { signIn: false });
    const guest = await fx.user('search-guest', { signIn: false });
    await prisma.user.update({ where: { id: suspended.id }, data: { status: 'SUSPENDED' } });

    const at = (dLat: number, dLng: number) => ({ lat: base.lat + dLat, lng: base.lng + dLng });
    const published = (hoursAgo: number) => new Date(Date.now() - hoursAgo * 3_600_000);

    ids.a = await fx.listing(host.id, at(0.01, 0.01), {
      title: 'A có hồ bơi',
      instantBook: true,
      weeklyDiscountPercent: 10,
      amenityKeys: [amenity.pool, amenity.wifi],
      publishedAt: published(1),
    });
    ids.b = await fx.listing(superhost.id, at(-0.01, 0.01), {
      title: 'B phòng riêng',
      roomType: 'PRIVATE_ROOM',
      maxGuests: 2,
      bedrooms: 1,
      beds: 1,
      basePrice: 500_000n,
      minNights: 3,
      cancellationPolicy: 'MODERATE',
      amenityKeys: [amenity.wifi],
      publishedAt: published(2),
    });
    ids.c = await fx.listing(host.id, at(0.2, 0.2), { title: 'C ngoài khung', amenityKeys: [amenity.pool] });
    ids.d = await fx.listing(host.id, at(0.01, -0.01), { title: 'D tạm ẩn', status: 'UNLISTED' });
    ids.e = await fx.listing(suspended.id, at(-0.01, -0.01), { title: 'E host bị khóa' });
    ids.f = await fx.listing(host.id, at(0.02, 0), { title: 'F có lịch kín', publishedAt: published(3) });

    // A: đêm day(10) giá riêng. F: day(20) bị chặn, booking giữ đêm day(25) và day(26).
    await prisma.listingCalendarDay.create({
      data: { listingId: ids.a, date: new Date(`${day(10)}T00:00:00Z`), priceOverride: 1_500_000n },
    });
    await prisma.listingCalendarDay.create({
      data: { listingId: ids.f, date: new Date(`${day(20)}T00:00:00Z`), isBlocked: true },
    });
    await fx.booking(ids.f, host.id, guest.id, day(25), day(27));
  });

  afterAll(async () => {
    await fx.cleanup();
    await app.close();
  });

  it('tìm theo khung bản đồ, chỉ ra listing đã xuất bản của host không bị khóa', async () => {
    const result = await search('');
    expect(found(result)).toEqual(new Set([ids.a, ids.b, ids.f]));
    expect(result.total).toBe(3);
    expect(result.truncated).toBe(false);
    // Mới xuất bản trước
    expect(result.items.map((item) => item.id)).toEqual([ids.a, ids.b, ids.f]);
    const card = result.items[0];
    expect(card.title).toBe('A có hồ bơi');
    expect(card.photoUrls).toHaveLength(2);
    expect(card.stay).toBeNull();
    expect(card.basePrice).toBe(1_000_000);
  });

  it('sitemap chỉ có listing đang hiển thị', async () => {
    const res = await http().get('/listings/sitemap').expect(200);
    const sitemap = res.body as SitemapListing[];
    const listed = new Set(sitemap.map((item) => item.id));
    expect([ids.a, ids.b, ids.c, ids.f].every((id) => listed.has(id))).toBe(true);
    expect(listed.has(ids.d)).toBe(false);
    expect(listed.has(ids.e)).toBe(false);
    expect(sitemap.find((item) => item.id === ids.a)).toEqual({ id: ids.a, updatedAt: expect.any(String) });
  });

  it('lọc theo số khách, loại phòng, tiện nghi, phòng ngủ, Instant Book, Superhost, chính sách hủy', async () => {
    expect(found(await search('guests=3'))).toEqual(new Set([ids.a, ids.f]));
    expect(found(await search('roomTypes=PRIVATE_ROOM'))).toEqual(new Set([ids.b]));
    expect(found(await search(`amenities=${amenity.wifi}`))).toEqual(new Set([ids.a, ids.b]));
    expect(found(await search(`amenities=${amenity.pool},${amenity.wifi}`))).toEqual(new Set([ids.a]));
    expect(found(await search(`amenities=${amenity.pool}&amenities=${amenity.wifi}`))).toEqual(new Set([ids.a]));
    expect(found(await search('minBedrooms=2'))).toEqual(new Set([ids.a, ids.f]));
    expect(found(await search('instantBook=true'))).toEqual(new Set([ids.a]));
    expect(found(await search('superhost=true'))).toEqual(new Set([ids.b]));
    expect(found(await search('cancellationPolicies=MODERATE,STRICT'))).toEqual(new Set([ids.b]));
  });

  it('khi có ngày: bỏ listing kín lịch hoặc sai số đêm; ngày trả phòng không tính là một đêm', async () => {
    // F bị chặn đêm day(20); B cần tối thiểu 3 đêm
    expect(found(await search(`checkIn=${day(20)}&checkOut=${day(22)}`))).toEqual(new Set([ids.a]));
    // Trả phòng đúng ngày booking của F bắt đầu: vẫn được
    expect(found(await search(`checkIn=${day(23)}&checkOut=${day(25)}`))).toEqual(new Set([ids.a, ids.f]));
    // Chồng lên đêm day(26) của booking
    expect(found(await search(`checkIn=${day(26)}&checkOut=${day(29)}`))).toEqual(new Set([ids.a, ids.b]));
  });

  it('trả tổng giá cả kỳ ở: giá riêng từng ngày và giảm giá theo tuần', async () => {
    const result = await search(`checkIn=${day(9)}&checkOut=${day(16)}`);
    const a = result.items.find((item) => item.id === ids.a)!;
    // 6 đêm × 1 000 000 + 1 đêm 1 500 000 = 7 500 000; giảm 10% theo tuần
    expect(a.stay).toEqual({
      nights: 7,
      subtotal: 7_500_000,
      discount: { type: 'WEEKLY', percent: 10, amount: 750_000 },
      total: 6_750_000,
    });
    const b = result.items.find((item) => item.id === ids.b)!;
    expect(b.stay).toMatchObject({ nights: 7, subtotal: 3_500_000, discount: null, total: 3_500_000 });
  });

  it('lọc theo giá mỗi đêm: giá gốc khi không có ngày, giá trung bình sau giảm khi có ngày', async () => {
    expect(found(await search('priceMax=600000'))).toEqual(new Set([ids.b]));
    expect(found(await search('priceMin=600000'))).toEqual(new Set([ids.a, ids.f]));
    // A: 6 750 000 / 7 ≈ 964 286 mỗi đêm
    const stay = `checkIn=${day(9)}&checkOut=${day(16)}`;
    expect(found(await search(`${stay}&priceMin=950000&priceMax=970000`))).toEqual(new Set([ids.a]));
  });

  it('phân trang', async () => {
    const page2 = await search('page=2');
    expect(page2.items).toEqual([]);
    expect(page2.total).toBe(3);
    expect(page2.page).toBe(2);
  });

  it('từ chối tham số sai', async () => {
    for (const query of [
      'bbox=1,2,3',
      'bbox=10,5,9,6',
      `checkIn=${day(3)}`,
      `checkIn=${day(5)}&checkOut=${day(5)}`,
      `checkIn=${day(-2)}&checkOut=${day(1)}`,
      'guests=0',
      'roomTypes=CASTLE',
      'priceMin=500&priceMax=100',
    ]) {
      const res = await http().get(`/listings/search?${query}`);
      expect(res.status, query).toBe(400);
      expect(res.body.error.code).toBe(ErrorCode.VALIDATION_FAILED);
    }
  });

  it('trang chi tiết: đủ thông tin công khai, listing không công khai trả 404', async () => {
    const res = await http().get(`/listings/${ids.a}`).expect(200);
    const detail = res.body as PublicListingDetail;
    expect(detail).toMatchObject({
      id: ids.a,
      title: 'A có hồ bơi',
      province: 'Lâm Đồng',
      ward: 'Phường Thử',
      basePrice: 1_000_000,
      weeklyDiscountPercent: 10,
      weeklyDiscountMinNights: 7,
      monthlyDiscountMinNights: 28,
      newListingPromoPercent: null,
      instantBook: true,
      host: { firstName: 'Lan', identityVerified: true, isSuperhost: false },
    });
    expect(detail.rooms).toEqual([{ type: 'BEDROOM', name: null, beds: [{ type: 'QUEEN', quantity: 1 }] }]);
    expect(detail.photos).toHaveLength(2);
    const group = detail.amenities.find((g) => g.key === `e2e_${fx.run}`)!;
    expect(group.amenities.map((a) => a.key)).toEqual([amenity.pool, amenity.wifi]);

    for (const id of [ids.d, ids.e, randomUUID()]) {
      await http().get(`/listings/${id}`).expect(404);
      await http().get(`/listings/${id}/availability?from=${day(1)}&to=${day(2)}`).expect(404);
      await http().get(`/listings/${id}/quote?checkIn=${day(1)}&checkOut=${day(2)}`).expect(404);
    }
  });

  it('lịch trống: không phân biệt ngày bị chặn với ngày đã có khách, ngày đã qua không trống', async () => {
    const res = await http().get(`/listings/${ids.f}/availability?from=${day(-1)}&to=${day(27)}`).expect(200);
    const availability = res.body as ListingAvailability;
    expect(availability.days).toHaveLength(29);
    const byDate = new Map(availability.days.map((d) => [d.date, d]));
    expect(byDate.get(day(-1))!.available).toBe(false);
    expect(byDate.get(day(19))!.available).toBe(true);
    expect(byDate.get(day(20))!.available).toBe(false);
    expect(byDate.get(day(25))!.available).toBe(false);
    expect(byDate.get(day(26))!.available).toBe(false);
    expect(byDate.get(day(27))!.available).toBe(true);
    expect(Object.keys(byDate.get(day(20))!).sort()).toEqual(['available', 'date', 'price']);

    const a = await http().get(`/listings/${ids.a}/availability?from=${day(9)}&to=${day(11)}`).expect(200);
    expect((a.body as ListingAvailability).days.map((d) => d.price)).toEqual([1_000_000, 1_500_000, 1_000_000]);
  });

  it('báo giá kỳ ở và báo lỗi cụ thể', async () => {
    const res = await http().get(`/listings/${ids.a}/quote?checkIn=${day(9)}&checkOut=${day(16)}&guests=2`).expect(200);
    const quote = res.body as StayQuote;
    expect(quote).toMatchObject({ nights: 7, subtotal: 7_500_000, total: 6_750_000, currency: 'VND' });
    expect(quote.nightlyRates).toHaveLength(7);
    expect(quote.nightlyRates[1]).toEqual({ date: day(10), price: 1_500_000 });

    const guests = await http().get(`/listings/${ids.a}/quote?checkIn=${day(9)}&checkOut=${day(10)}&guests=5`);
    expect(guests.status).toBe(400);
    expect(guests.body.error.code).toBe(ErrorCode.LISTING_GUESTS_EXCEEDED);

    const nights = await http().get(`/listings/${ids.b}/quote?checkIn=${day(9)}&checkOut=${day(11)}`);
    expect(nights.status).toBe(400);
    expect(nights.body.error.code).toBe(ErrorCode.LISTING_NIGHTS_OUT_OF_RANGE);

    const taken = await http().get(`/listings/${ids.f}/quote?checkIn=${day(19)}&checkOut=${day(21)}`);
    expect(taken.status).toBe(409);
    expect(taken.body.error.code).toBe(ErrorCode.LISTING_DATES_UNAVAILABLE);
  });

  it('không response công khai nào chứa vị trí thật hay địa chỉ chính xác', async () => {
    const exact = await app.get(PrismaService).listing.findUniqueOrThrow({
      where: { id: ids.a },
      select: { latitude: true, longitude: true },
    });
    const bodies = await Promise.all(
      [
        `/listings/search?bbox=${bbox}`,
        `/listings/search?bbox=${bbox}&checkIn=${day(9)}&checkOut=${day(16)}`,
        `/listings/${ids.a}`,
        `/listings/${ids.a}/availability?from=${day(1)}&to=${day(30)}`,
        `/listings/${ids.a}/quote?checkIn=${day(9)}&checkOut=${day(16)}`,
      ].map(async (url) => (await http().get(url).expect(200)).body as unknown),
    );
    for (const body of bodies) {
      const keys = allKeys(body);
      for (const key of PRIVATE_LISTING_KEYS) {
        expect(keys.has(key), key).toBe(false);
      }
      const json = JSON.stringify(body);
      expect(json).not.toContain(String(exact.latitude));
      expect(json).not.toContain(String(exact.longitude));
      expect(json).not.toContain('Bí Mật');
      expect(json).not.toContain('N123456789');
    }
  });

  it('gợi ý địa điểm mở cho khách chưa đăng nhập, tra địa chỉ từ tọa độ thì không', async () => {
    // Truy vấn quá ngắn: bị từ chối ở bước kiểm tra (400) chứ không phải vì chưa đăng nhập (401)
    await http().get('/geocoding/search?q=a').expect(400);
    await http().get('/geocoding/reverse?lat=10&lng=106').expect(401);
  });
});
