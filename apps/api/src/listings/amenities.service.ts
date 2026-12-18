import { Injectable } from '@nestjs/common';
import type { AmenityGroupDto } from '@beeana/shared';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class AmenitiesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Tiện nghi đang dùng, theo nhóm và thứ tự admin sắp xếp (A4) */
  async listGroups(): Promise<AmenityGroupDto[]> {
    const groups = await this.prisma.amenityGroup.findMany({
      orderBy: { position: 'asc' },
      include: { amenities: { where: { isActive: true }, orderBy: { position: 'asc' } } },
    });
    return groups
      .filter((group) => group.amenities.length > 0)
      .map((group) => ({
        key: group.key,
        name: group.name as Record<string, string>,
        amenities: group.amenities.map((amenity) => ({
          id: amenity.id,
          key: amenity.key,
          name: amenity.name as Record<string, string>,
          icon: amenity.icon,
        })),
      }));
  }
}
