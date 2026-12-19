import { z } from 'zod';
import type { ListingCard } from './search.js';
import { ValidationMessage as M } from './validation.js';

/*
 * Danh sách yêu thích (G6): mỗi người tạo nhiều danh sách, thả tim để lưu listing.
 * Chủ danh sách bật chia sẻ thì có link; ai có link cũng xem được, không cần đăng nhập.
 */

export const WISHLIST_NAME_MAX_LENGTH = 50;
export const WISHLISTS_MAX = 50;

const wishlistName = z
  .string()
  .trim()
  .min(1, { error: M.required })
  .max(WISHLIST_NAME_MAX_LENGTH, { error: M.tooLong });

export const createWishlistSchema = z.object({
  name: wishlistName,
  /** Lưu luôn listing này vào danh sách mới (thả tim khi chưa có danh sách phù hợp) */
  listingId: z.uuid().optional(),
});
export type CreateWishlistInput = z.infer<typeof createWishlistSchema>;

export const renameWishlistSchema = z.object({ name: wishlistName });
export type RenameWishlistInput = z.infer<typeof renameWishlistSchema>;

export interface WishlistSummary {
  id: string;
  name: string;
  itemCount: number;
  /** Ảnh bìa của listing được lưu gần nhất */
  coverPhotoUrl: string | null;
  /** Danh sách có chứa listing đang hỏi không (khi gọi kèm ?listingId) */
  containsListing: boolean;
  shared: boolean;
  updatedAt: string;
}

export interface WishlistDetail {
  id: string;
  name: string;
  /** null = chưa bật chia sẻ */
  shareToken: string | null;
  /** Listing mới lưu trước; listing không còn công khai bị bỏ qua */
  items: ListingCard[];
  createdAt: string;
  updatedAt: string;
}

/** Danh sách xem qua link chia sẻ */
export interface SharedWishlist {
  name: string;
  ownerFirstName: string;
  items: ListingCard[];
}
