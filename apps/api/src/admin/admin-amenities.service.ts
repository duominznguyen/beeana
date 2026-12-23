import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import {
  ErrorCode,
  type AdminAmenityGroup,
  type CreateAmenityGroupInput,
  type CreateAmenityInput,
  type UpdateAmenityGroupInput,
  type UpdateAmenityInput,
} from '@beeana/shared';
import { writeAudit } from '../audit/audit.js';
import { AppException } from '../common/errors/app.exception.js';
import { isUniqueViolation } from '../common/errors/prisma-errors.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

type Tx = Prisma.TransactionClient;

/** Tên theo ngôn ngữ như lưu trong DB: bỏ bản tiếng Anh khi để trống */
function storedName(name: { vi: string; en: string }): Prisma.InputJsonObject {
  return name.en ? { vi: name.vi, en: name.en } : { vi: name.vi };
}

/**
 * Admin quản lý tiện nghi (A4): nhóm, tên đa ngôn ngữ, icon, thứ tự hiển thị.
 * Khóa không đổi được sau khi tạo (bộ lọc tìm kiếm và link đã chia sẻ dùng khóa). Tiện nghi đang được
 * listing dùng thì chỉ ẩn được, không xóa được, để listing không mất tiện nghi mà host không hay biết.
 */
@Injectable()
export class AdminAmenitiesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Mọi nhóm và tiện nghi, kể cả tiện nghi đang ẩn, theo thứ tự hiển thị */
  async list(): Promise<AdminAmenityGroup[]> {
    const groups = await this.prisma.amenityGroup.findMany({
      orderBy: [{ position: 'asc' }, { key: 'asc' }],
      include: {
        amenities: {
          orderBy: [{ position: 'asc' }, { key: 'asc' }],
          include: { _count: { select: { listings: true } } },
        },
      },
    });
    return groups.map((group) => ({
      id: group.id,
      key: group.key,
      name: group.name as Record<string, string>,
      position: group.position,
      amenities: group.amenities.map((amenity) => ({
        id: amenity.id,
        key: amenity.key,
        name: amenity.name as Record<string, string>,
        icon: amenity.icon,
        groupId: amenity.groupId,
        position: amenity.position,
        isActive: amenity.isActive,
        listingCount: amenity._count.listings,
      })),
    }));
  }

  async createGroup(adminId: string, input: CreateAmenityGroupInput): Promise<AdminAmenityGroup[]> {
    await this.unique(() =>
      this.prisma.$transaction(async (tx) => {
        const last = await tx.amenityGroup.aggregate({ _max: { position: true } });
        const group = await tx.amenityGroup.create({
          data: { key: input.key, name: storedName(input.name), position: (last._max.position ?? -1) + 1 },
        });
        await this.audit(tx, adminId, 'amenity_group.created', 'AmenityGroup', group.id, { key: group.key });
      }),
    );
    return this.list();
  }

  async updateGroup(
    adminId: string,
    id: string,
    input: UpdateAmenityGroupInput,
  ): Promise<AdminAmenityGroup[]> {
    await this.prisma.$transaction(async (tx) => {
      const group = await tx.amenityGroup.findUnique({ where: { id } });
      if (!group) {
        throw new NotFoundException();
      }
      const name = storedName(input.name);
      await tx.amenityGroup.update({ where: { id }, data: { name } });
      await this.audit(tx, adminId, 'amenity_group.updated', 'AmenityGroup', id, {
        key: group.key,
        from: { name: group.name as Prisma.InputJsonValue },
        to: { name },
      });
    });
    return this.list();
  }

  async deleteGroup(adminId: string, id: string): Promise<AdminAmenityGroup[]> {
    await this.prisma.$transaction(async (tx) => {
      const group = await tx.amenityGroup.findUnique({
        where: { id },
        include: { _count: { select: { amenities: true } } },
      });
      if (!group) {
        throw new NotFoundException();
      }
      if (group._count.amenities > 0) {
        throw new AppException(
          ErrorCode.AMENITY_GROUP_NOT_EMPTY,
          'Delete or move the amenities of this group first',
          HttpStatus.CONFLICT,
        );
      }
      await tx.amenityGroup.delete({ where: { id } });
      await this.audit(tx, adminId, 'amenity_group.deleted', 'AmenityGroup', id, { key: group.key });
    });
    return this.list();
  }

  /** Thứ tự mới của các nhóm: phải gửi đủ mọi nhóm */
  async reorderGroups(adminId: string, ids: string[]): Promise<AdminAmenityGroup[]> {
    await this.prisma.$transaction(async (tx) => {
      const groups = await tx.amenityGroup.findMany({ select: { id: true } });
      this.assertSameSet(
        groups.map((group) => group.id),
        ids,
      );
      for (const [position, id] of ids.entries()) {
        await tx.amenityGroup.update({ where: { id }, data: { position } });
      }
      await this.audit(tx, adminId, 'amenity_group.reordered', 'AmenityGroup', ids[0], { ids });
    });
    return this.list();
  }

  async createAmenity(adminId: string, input: CreateAmenityInput): Promise<AdminAmenityGroup[]> {
    await this.unique(() =>
      this.prisma.$transaction(async (tx) => {
        await this.findGroup(tx, input.groupId);
        const amenity = await tx.amenity.create({
          data: {
            key: input.key,
            groupId: input.groupId,
            name: storedName(input.name),
            icon: input.icon,
            position: await this.nextPosition(tx, input.groupId),
          },
        });
        await this.audit(tx, adminId, 'amenity.created', 'Amenity', amenity.id, { key: amenity.key });
      }),
    );
    return this.list();
  }

  async updateAmenity(adminId: string, id: string, input: UpdateAmenityInput): Promise<AdminAmenityGroup[]> {
    await this.prisma.$transaction(async (tx) => {
      const amenity = await tx.amenity.findUnique({ where: { id } });
      if (!amenity) {
        throw new NotFoundException();
      }
      const data: Prisma.AmenityUncheckedUpdateInput = {};
      const from: Record<string, Prisma.InputJsonValue | null> = {};
      const to: Record<string, Prisma.InputJsonValue | null> = {};
      if (input.name) {
        data.name = storedName(input.name);
        from.name = amenity.name as Prisma.InputJsonValue;
        to.name = data.name;
      }
      if (input.icon !== undefined && input.icon !== amenity.icon) {
        data.icon = input.icon;
        from.icon = amenity.icon;
        to.icon = input.icon;
      }
      if (input.isActive !== undefined && input.isActive !== amenity.isActive) {
        data.isActive = input.isActive;
        from.isActive = amenity.isActive;
        to.isActive = input.isActive;
      }
      if (input.groupId && input.groupId !== amenity.groupId) {
        await this.findGroup(tx, input.groupId);
        data.groupId = input.groupId;
        data.position = await this.nextPosition(tx, input.groupId);
        from.groupId = amenity.groupId;
        to.groupId = input.groupId;
      }
      await tx.amenity.update({ where: { id }, data });
      await this.audit(tx, adminId, 'amenity.updated', 'Amenity', id, { key: amenity.key, from, to });
    });
    return this.list();
  }

  async deleteAmenity(adminId: string, id: string): Promise<AdminAmenityGroup[]> {
    await this.prisma.$transaction(async (tx) => {
      const amenity = await tx.amenity.findUnique({
        where: { id },
        include: { _count: { select: { listings: true } } },
      });
      if (!amenity) {
        throw new NotFoundException();
      }
      if (amenity._count.listings > 0) {
        throw new AppException(
          ErrorCode.AMENITY_IN_USE,
          `${amenity._count.listings} listings use this amenity; hide it instead`,
          HttpStatus.CONFLICT,
        );
      }
      await tx.amenity.delete({ where: { id } });
      await this.audit(tx, adminId, 'amenity.deleted', 'Amenity', id, { key: amenity.key });
    });
    return this.list();
  }

  /** Thứ tự mới của các tiện nghi trong một nhóm: phải gửi đủ mọi tiện nghi của nhóm */
  async reorderAmenities(adminId: string, groupId: string, ids: string[]): Promise<AdminAmenityGroup[]> {
    await this.prisma.$transaction(async (tx) => {
      await this.findGroup(tx, groupId);
      const amenities = await tx.amenity.findMany({ where: { groupId }, select: { id: true } });
      this.assertSameSet(
        amenities.map((amenity) => amenity.id),
        ids,
      );
      for (const [position, id] of ids.entries()) {
        await tx.amenity.update({ where: { id }, data: { position } });
      }
      await this.audit(tx, adminId, 'amenity.reordered', 'AmenityGroup', groupId, { ids });
    });
    return this.list();
  }

  private async findGroup(tx: Tx, id: string) {
    const group = await tx.amenityGroup.findUnique({ where: { id }, select: { id: true } });
    if (!group) {
      throw new AppException(ErrorCode.BAD_REQUEST, 'Unknown amenity group');
    }
    return group;
  }

  private async nextPosition(tx: Tx, groupId: string): Promise<number> {
    const last = await tx.amenity.aggregate({ where: { groupId }, _max: { position: true } });
    return (last._max.position ?? -1) + 1;
  }

  private assertSameSet(expected: string[], actual: string[]) {
    const wanted = new Set(expected);
    if (
      actual.length !== wanted.size ||
      new Set(actual).size !== actual.length ||
      !actual.every((id) => wanted.has(id))
    ) {
      throw new AppException(ErrorCode.BAD_REQUEST, 'The new order must list every item exactly once');
    }
  }

  private async unique(run: () => Promise<unknown>) {
    try {
      await run();
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppException(ErrorCode.AMENITY_KEY_TAKEN, 'This key is already used', HttpStatus.CONFLICT);
      }
      throw error;
    }
  }

  private audit(
    tx: Tx,
    adminId: string,
    action:
      | 'amenity_group.created'
      | 'amenity_group.updated'
      | 'amenity_group.deleted'
      | 'amenity_group.reordered'
      | 'amenity.created'
      | 'amenity.updated'
      | 'amenity.deleted'
      | 'amenity.reordered',
    entityType: 'AmenityGroup' | 'Amenity',
    entityId: string,
    metadata: Prisma.InputJsonObject,
  ) {
    return writeAudit(tx, { actorId: adminId, action, entityType, entityId, metadata });
  }
}
