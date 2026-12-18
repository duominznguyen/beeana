import type { ListingStatus } from '@beeana/shared';
import type { Prisma } from '../generated/prisma/client.js';

/*
 * Khóa dòng trong transaction để các thao tác đổi trạng thái listing không giẫm lên nhau.
 *
 * Listing chỉ PUBLISHED khi vừa được admin duyệt vừa có host đã xác minh danh tính (C8).
 * Hai việc này do hai admin làm độc lập, theo thứ tự bất kỳ. Để không có trường hợp mỗi bên
 * thấy bên kia "chưa xong" rồi cùng bỏ qua, mọi transaction đọc trạng thái xác minh để quyết định
 * công bố đều khóa dòng User của host trước, rồi mới khóa listing (cùng một thứ tự, tránh deadlock).
 */

type Tx = Prisma.TransactionClient;

export interface LockedListing {
  id: string;
  hostId: string;
  status: ListingStatus;
  lastCompletedStep: number;
  publishedAt: Date | null;
}

/** Khóa dòng User của host; trả về host đã xác minh danh tính chưa (đọc giá trị mới nhất). */
export async function lockHost(tx: Tx, hostId: string): Promise<{ identityVerified: boolean }> {
  const [row] = await tx.$queryRaw<{ identityVerifiedAt: Date | null }[]>`
    SELECT "identityVerifiedAt" FROM "User" WHERE "id" = ${hostId}::uuid FOR UPDATE`;
  return { identityVerified: !!row?.identityVerifiedAt };
}

/** Khóa một listing. hostId có thì chỉ khóa nếu đúng chủ. null nếu không tìm thấy. */
export async function lockListing(
  tx: Tx,
  id: string,
  hostId?: string,
): Promise<LockedListing | null> {
  const rows = hostId
    ? await tx.$queryRaw<LockedListing[]>`
        SELECT "id", "hostId", "status", "lastCompletedStep", "publishedAt" FROM "Listing"
        WHERE "id" = ${id}::uuid AND "hostId" = ${hostId}::uuid FOR UPDATE`
    : await tx.$queryRaw<LockedListing[]>`
        SELECT "id", "hostId", "status", "lastCompletedStep", "publishedAt" FROM "Listing"
        WHERE "id" = ${id}::uuid FOR UPDATE`;
  return rows[0] ?? null;
}

/**
 * Trạng thái của một listing đã được duyệt khi đưa lên lại (duyệt, host hiện lại, admin gỡ ẩn):
 * công khai nếu host đã xác minh, nếu chưa thì chờ ở APPROVED.
 */
export function approvedListingData(
  listing: Pick<LockedListing, 'publishedAt'>,
  identityVerified: boolean,
  now = new Date(),
): Pick<Prisma.ListingUpdateInput, 'status' | 'publishedAt'> {
  return identityVerified
    ? { status: 'PUBLISHED', publishedAt: listing.publishedAt ?? now }
    : { status: 'APPROVED' };
}
