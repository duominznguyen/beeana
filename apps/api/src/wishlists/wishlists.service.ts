import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import {
  ErrorCode,
  WISHLISTS_MAX,
  type CreateWishlistInput,
  type ListingCard,
  type SharedWishlist,
  type WishlistDetail,
  type WishlistShare,
  type WishlistSummary,
} from '@beeana/shared';
import { randomBytes } from 'node:crypto';
import { AppException } from '../common/errors/app.exception.js';
import type { Prisma } from '../generated/prisma/client.js';
import {
  PUBLIC_LISTING_WHERE,
  PublicListingMapper,
  listingCardSelect,
} from '../listings/public-listing.mapper.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** Token chia sẻ: 24 byte ngẫu nhiên, mã hóa base64url thành 32 ký tự */
export const SHARE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{32}$/;

/** Chỉ đếm và hiện listing còn công khai (listing bị ẩn sau khi lưu thì tạm biến mất khỏi danh sách) */
const publicItems = { listing: PUBLIC_LISTING_WHERE } satisfies Prisma.WishlistItemWhereInput;

const summarySelect = {
  id: true,
  name: true,
  shareToken: true,
  updatedAt: true,
  _count: { select: { items: { where: publicItems } } },
  items: {
    where: publicItems,
    orderBy: { createdAt: 'desc' },
    take: 1,
    select: {
      listing: {
        select: { photos: { orderBy: { position: 'asc' }, take: 1, select: { objectKey: true } } },
      },
    },
  },
} satisfies Prisma.WishlistSelect;

const itemsSelect = {
  items: {
    where: publicItems,
    orderBy: { createdAt: 'desc' },
    select: { listing: { select: listingCardSelect } },
  },
} satisfies Prisma.WishlistSelect;

/** Danh sách yêu thích (G6). Danh sách của người khác trả 404 như không tồn tại. */
@Injectable()
export class WishlistsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mapper: PublicListingMapper,
  ) {}

  async list(userId: string, listingId?: string): Promise<WishlistSummary[]> {
    const [wishlists, containing] = await Promise.all([
      this.prisma.wishlist.findMany({
        where: { userId },
        orderBy: { updatedAt: 'desc' },
        select: summarySelect,
      }),
      listingId
        ? this.prisma.wishlistItem.findMany({
            where: { listingId, wishlist: { userId } },
            select: { wishlistId: true },
          })
        : [],
    ]);
    const containingIds = new Set(containing.map((item) => item.wishlistId));
    return wishlists.map((wishlist) => {
      const cover = wishlist.items[0]?.listing.photos[0];
      return {
        id: wishlist.id,
        name: wishlist.name,
        itemCount: wishlist._count.items,
        coverPhotoUrl: cover ? this.mapper.url(cover.objectKey) : null,
        containsListing: containingIds.has(wishlist.id),
        shared: wishlist.shareToken !== null,
        updatedAt: wishlist.updatedAt.toISOString(),
      };
    });
  }

  /** Tạo danh sách; kèm listingId thì lưu luôn listing đó */
  async create(userId: string, input: CreateWishlistInput): Promise<WishlistSummary> {
    if (input.listingId) {
      await this.assertPublicListing(input.listingId);
    }
    const id = await this.prisma.$transaction(async (tx) => {
      // Khóa dòng user để hai request tạo cùng lúc không vượt giới hạn
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId}::uuid FOR UPDATE`;
      if ((await tx.wishlist.count({ where: { userId } })) >= WISHLISTS_MAX) {
        throw new AppException(
          ErrorCode.WISHLIST_LIMIT,
          `At most ${WISHLISTS_MAX} wishlists`,
          HttpStatus.CONFLICT,
        );
      }
      const wishlist = await tx.wishlist.create({
        data: {
          userId,
          name: input.name,
          items: input.listingId ? { create: { listingId: input.listingId } } : undefined,
        },
        select: { id: true },
      });
      return wishlist.id;
    });
    const summaries = await this.list(userId, input.listingId);
    return summaries.find((summary) => summary.id === id)!;
  }

  async get(userId: string, id: string): Promise<WishlistDetail> {
    const wishlist = await this.prisma.wishlist.findFirst({
      where: { id, userId },
      select: { id: true, name: true, shareToken: true, createdAt: true, updatedAt: true, ...itemsSelect },
    });
    if (!wishlist) {
      throw new NotFoundException();
    }
    return {
      id: wishlist.id,
      name: wishlist.name,
      shareToken: wishlist.shareToken,
      items: this.cards(wishlist.items),
      createdAt: wishlist.createdAt.toISOString(),
      updatedAt: wishlist.updatedAt.toISOString(),
    };
  }

  async rename(userId: string, id: string, name: string): Promise<WishlistDetail> {
    await this.assertOwner(userId, id);
    await this.prisma.wishlist.update({ where: { id }, data: { name } });
    return this.get(userId, id);
  }

  async remove(userId: string, id: string): Promise<void> {
    const { count } = await this.prisma.wishlist.deleteMany({ where: { id, userId } });
    if (count === 0) {
      throw new NotFoundException();
    }
  }

  /** Lưu listing vào danh sách; đã có thì thôi */
  async addItem(userId: string, id: string, listingId: string): Promise<void> {
    await this.assertOwner(userId, id);
    await this.assertPublicListing(listingId);
    await this.prisma.$transaction([
      this.prisma.wishlistItem.createMany({ data: [{ wishlistId: id, listingId }], skipDuplicates: true }),
      this.prisma.wishlist.update({ where: { id }, data: { updatedAt: new Date() } }),
    ]);
  }

  async removeItem(userId: string, id: string, listingId: string): Promise<void> {
    await this.assertOwner(userId, id);
    await this.prisma.wishlistItem.deleteMany({ where: { wishlistId: id, listingId } });
  }

  /** Id các listing đã lưu trong bất kỳ danh sách nào (để tô tim) */
  async savedListingIds(userId: string): Promise<string[]> {
    const items = await this.prisma.wishlistItem.findMany({
      where: { wishlist: { userId } },
      distinct: ['listingId'],
      select: { listingId: true },
    });
    return items.map((item) => item.listingId);
  }

  /** Bỏ tim: gỡ listing khỏi mọi danh sách của mình */
  async unsave(userId: string, listingId: string): Promise<void> {
    await this.prisma.wishlistItem.deleteMany({ where: { listingId, wishlist: { userId } } });
  }

  /** Bật chia sẻ (đã bật thì trả lại token cũ) */
  async share(userId: string, id: string): Promise<WishlistShare> {
    const wishlist = await this.prisma.wishlist.findFirst({
      where: { id, userId },
      select: { shareToken: true },
    });
    if (!wishlist) {
      throw new NotFoundException();
    }
    if (wishlist.shareToken) {
      return { shareToken: wishlist.shareToken };
    }
    const shareToken = randomBytes(24).toString('base64url');
    await this.prisma.wishlist.update({ where: { id }, data: { shareToken } });
    return { shareToken };
  }

  /** Tắt chia sẻ: link cũ hết hiệu lực, bật lại sẽ có link mới */
  async unshare(userId: string, id: string): Promise<void> {
    const { count } = await this.prisma.wishlist.updateMany({
      where: { id, userId },
      data: { shareToken: null },
    });
    if (count === 0) {
      throw new NotFoundException();
    }
  }

  /** Xem qua link chia sẻ, không cần đăng nhập */
  async shared(token: string): Promise<SharedWishlist> {
    const wishlist = SHARE_TOKEN_PATTERN.test(token)
      ? await this.prisma.wishlist.findFirst({
          where: { shareToken: token, user: { status: 'ACTIVE' } },
          select: { name: true, user: { select: { firstName: true } }, ...itemsSelect },
        })
      : null;
    if (!wishlist) {
      throw new NotFoundException();
    }
    return {
      name: wishlist.name,
      ownerFirstName: wishlist.user.firstName,
      items: this.cards(wishlist.items),
    };
  }

  private cards(items: { listing: Parameters<PublicListingMapper['toCard']>[0] }[]): ListingCard[] {
    return items.map((item) => this.mapper.toCard(item.listing));
  }

  private async assertOwner(userId: string, id: string): Promise<void> {
    if ((await this.prisma.wishlist.count({ where: { id, userId } })) === 0) {
      throw new NotFoundException();
    }
  }

  private async assertPublicListing(listingId: string): Promise<void> {
    const count = await this.prisma.listing.count({ where: { id: listingId, ...PUBLIC_LISTING_WHERE } });
    if (count === 0) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Listing not found', HttpStatus.NOT_FOUND);
    }
  }
}
