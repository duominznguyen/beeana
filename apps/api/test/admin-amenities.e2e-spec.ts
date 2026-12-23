import type { NestExpressApplication } from '@nestjs/platform-express';
import { ErrorCode, type AdminAmenityGroup, type AmenityGroupDto, type ListingDetail } from '@beeana/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { GuestFixtures } from './fixtures.js';
import { createTestApp } from './helpers.js';

const HUE = { lat: 16.4637, lng: 107.5909 };

/*
 * Nhóm và tiện nghi là dữ liệu dùng chung: test chỉ đụng tới nhóm/tiện nghi do chính nó tạo (khóa test_*),
 * và không đổi thứ tự các nhóm có sẵn.
 */
describe('Admin amenities (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let fx: GuestFixtures;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    fx = new GuestFixtures(app);
  });

  afterAll(async () => {
    await fx.cleanup();
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const key = (name: string) => `test_${name}_${fx.run}`;

  /** Ghi lại id để fixtures dọn (listing xóa trước, rồi tiện nghi, rồi nhóm) */
  function track(groups: AdminAmenityGroup[]) {
    for (const group of groups.filter((candidate) => candidate.key.startsWith('test_'))) {
      if (group.key.endsWith(fx.run) && !fx.groupIds.includes(group.id)) {
        fx.groupIds.push(group.id);
      }
      for (const amenity of group.amenities) {
        if (amenity.key.endsWith(fx.run) && !fx.amenityIds.includes(amenity.id)) {
          fx.amenityIds.push(amenity.id);
        }
      }
    }
    return groups;
  }

  function groupOf(groups: AdminAmenityGroup[], groupKey: string) {
    return groups.find((group) => group.key === groupKey)!;
  }

  it('is only for admins', async () => {
    const user = await fx.user('am-user');
    await http().get('/admin/amenities').set('Cookie', user.cookie).expect(403);
    await http()
      .post('/admin/amenity-groups')
      .set('Cookie', user.cookie)
      .send({ key: key('nope'), name: { vi: 'Không' } })
      .expect(403);
  });

  it('adds groups and amenities with a fixed key, an icon and Vietnamese and English names', async () => {
    const admin = await fx.user('am-admin', { role: 'ADMIN' });
    const groupKey = key('outdoor');
    const created = track(
      (
        await http()
          .post('/admin/amenity-groups')
          .set('Cookie', admin.cookie)
          .send({ key: groupKey, name: { vi: 'Ngoài trời', en: 'Outdoor' } })
          .expect(201)
      ).body as AdminAmenityGroup[],
    );
    const group = groupOf(created, groupKey);
    expect(group).toMatchObject({ name: { vi: 'Ngoài trời', en: 'Outdoor' }, amenities: [] });
    expect(group.position).toBe(Math.max(...created.map((candidate) => candidate.position)));

    const taken = await http()
      .post('/admin/amenity-groups')
      .set('Cookie', admin.cookie)
      .send({ key: groupKey, name: { vi: 'Trùng' } })
      .expect(409);
    expect(taken.body.error.code).toBe(ErrorCode.AMENITY_KEY_TAKEN);
    const badKey = await http()
      .post('/admin/amenity-groups')
      .set('Cookie', admin.cookie)
      .send({ key: 'Ngoài Trời', name: { vi: 'Sai' } })
      .expect(400);
    expect(badKey.body.error.issues).toEqual([{ path: 'key', message: 'keyInvalid' }]);

    const badIcon = await http()
      .post('/admin/amenities')
      .set('Cookie', admin.cookie)
      .send({ key: key('bbq'), groupId: group.id, name: { vi: 'Bếp nướng' }, icon: 'Flame Icon' })
      .expect(400);
    expect(badIcon.body.error.issues).toEqual([{ path: 'icon', message: 'iconInvalid' }]);

    const withAmenities = track(
      (
        await http()
          .post('/admin/amenities')
          .set('Cookie', admin.cookie)
          .send({ key: key('bbq'), groupId: group.id, name: { vi: 'Bếp nướng', en: '' }, icon: 'flame' })
          .expect(201)
      ).body as AdminAmenityGroup[],
    );
    expect(groupOf(withAmenities, groupKey).amenities).toEqual([
      expect.objectContaining({
        key: key('bbq'),
        name: { vi: 'Bếp nướng' },
        icon: 'flame',
        position: 0,
        isActive: true,
        listingCount: 0,
      }),
    ]);

    const publicGroups = (await http().get('/amenities').expect(200)).body as AmenityGroupDto[];
    expect(publicGroups.find((candidate) => candidate.key === groupKey)?.amenities).toEqual([
      expect.objectContaining({ key: key('bbq'), name: { vi: 'Bếp nướng' }, icon: 'flame' }),
    ]);

    const renamed = (
      await http()
        .patch(`/admin/amenity-groups/${group.id}`)
        .set('Cookie', admin.cookie)
        .send({ name: { vi: 'Sân vườn', en: 'Garden' } })
        .expect(200)
    ).body as AdminAmenityGroup[];
    expect(groupOf(renamed, groupKey).name).toEqual({ vi: 'Sân vườn', en: 'Garden' });

    const audits = await prisma.auditLog.findMany({
      where: { actorId: admin.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(audits.map((audit) => audit.action)).toEqual([
      'amenity_group.created',
      'amenity.created',
      'amenity_group.updated',
    ]);
  });

  it('only hides an amenity that listings use, and drops it from the public list and the wizard', async () => {
    const admin = await fx.user('am-admin', { role: 'ADMIN' });
    const host = await fx.user('am-host');
    const groupKey = key('hidden');
    let groups = track(
      (
        await http()
          .post('/admin/amenity-groups')
          .set('Cookie', admin.cookie)
          .send({ key: groupKey, name: { vi: 'Ẩn' } })
          .expect(201)
      ).body as AdminAmenityGroup[],
    );
    const groupId = groupOf(groups, groupKey).id;
    for (const name of ['sauna', 'hammock']) {
      groups = track(
        (
          await http()
            .post('/admin/amenities')
            .set('Cookie', admin.cookie)
            .send({ key: key(name), groupId, name: { vi: name }, icon: 'circle' })
            .expect(201)
        ).body as AdminAmenityGroup[],
      );
    }
    const [sauna, hammock] = groupOf(groups, groupKey).amenities;
    const listingId = await fx.listing(host.id, HUE, { amenityKeys: [key('sauna')] });

    const inUse = await http().delete(`/admin/amenities/${sauna.id}`).set('Cookie', admin.cookie).expect(409);
    expect(inUse.body.error.code).toBe(ErrorCode.AMENITY_IN_USE);

    groups = (
      await http()
        .patch(`/admin/amenities/${sauna.id}`)
        .set('Cookie', admin.cookie)
        .send({ isActive: false })
        .expect(200)
    ).body as AdminAmenityGroup[];
    expect(groupOf(groups, groupKey).amenities[0]).toMatchObject({ isActive: false, listingCount: 1 });

    const publicGroups = (await http().get('/amenities').expect(200)).body as AmenityGroupDto[];
    expect(publicGroups.find((candidate) => candidate.key === groupKey)?.amenities.map((a) => a.key)).toEqual(
      [key('hammock')],
    );
    const own = (await http().get(`/host/listings/${listingId}`).set('Cookie', host.cookie).expect(200))
      .body as ListingDetail;
    expect(own.amenityIds).toEqual([]);
    // Lưu lại bước Tiện nghi với danh sách host đang thấy vẫn được
    await http()
      .patch(`/host/listings/${listingId}/amenities`)
      .set('Cookie', host.cookie)
      .send({ amenityIds: [...own.amenityIds, hammock.id] })
      .expect(200);

    // Thứ tự trong nhóm: phải gửi đủ mọi tiện nghi
    await http()
      .put(`/admin/amenity-groups/${groupId}/order`)
      .set('Cookie', admin.cookie)
      .send({ ids: [hammock.id] })
      .expect(400);
    groups = (
      await http()
        .put(`/admin/amenity-groups/${groupId}/order`)
        .set('Cookie', admin.cookie)
        .send({ ids: [hammock.id, sauna.id] })
        .expect(200)
    ).body as AdminAmenityGroup[];
    expect(groupOf(groups, groupKey).amenities.map((amenity) => [amenity.key, amenity.position])).toEqual([
      [key('hammock'), 0],
      [key('sauna'), 1],
    ]);
    await http()
      .put('/admin/amenity-groups/order')
      .set('Cookie', admin.cookie)
      .send({ ids: [groupId] })
      .expect(400);

    const notEmpty = await http()
      .delete(`/admin/amenity-groups/${groupId}`)
      .set('Cookie', admin.cookie)
      .expect(409);
    expect(notEmpty.body.error.code).toBe(ErrorCode.AMENITY_GROUP_NOT_EMPTY);
  });

  it('deletes an unused amenity and an empty group', async () => {
    const admin = await fx.user('am-admin', { role: 'ADMIN' });
    const groupKey = key('temp');
    let groups = track(
      (
        await http()
          .post('/admin/amenity-groups')
          .set('Cookie', admin.cookie)
          .send({ key: groupKey, name: { vi: 'Tạm' } })
          .expect(201)
      ).body as AdminAmenityGroup[],
    );
    const groupId = groupOf(groups, groupKey).id;
    groups = track(
      (
        await http()
          .post('/admin/amenities')
          .set('Cookie', admin.cookie)
          // Form web gửi dữ liệu đã parse: không có icon là null
          .send({ key: key('temp_item'), groupId, name: { vi: 'Tạm' }, icon: null })
          .expect(201)
      ).body as AdminAmenityGroup[],
    );
    const amenity = groupOf(groups, groupKey).amenities[0];
    expect(amenity.icon).toBeNull();
    const withIcon = (
      await http()
        .patch(`/admin/amenities/${amenity.id}`)
        .set('Cookie', admin.cookie)
        .send({ icon: 'circle' })
        .expect(200)
    ).body as AdminAmenityGroup[];
    expect(groupOf(withIcon, groupKey).amenities[0].icon).toBe('circle');
    const cleared = (
      await http()
        .patch(`/admin/amenities/${amenity.id}`)
        .set('Cookie', admin.cookie)
        .send({ icon: '' })
        .expect(200)
    ).body as AdminAmenityGroup[];
    expect(groupOf(cleared, groupKey).amenities[0].icon).toBeNull();
    await http().delete(`/admin/amenities/${amenity.id}`).set('Cookie', admin.cookie).expect(200);
    groups = (await http().delete(`/admin/amenity-groups/${groupId}`).set('Cookie', admin.cookie).expect(200))
      .body as AdminAmenityGroup[];
    expect(groups.some((group) => group.id === groupId)).toBe(false);
    expect(await prisma.amenity.count({ where: { id: amenity.id } })).toBe(0);
  });
});
