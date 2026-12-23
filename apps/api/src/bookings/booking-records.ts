import { HttpStatus, NotFoundException } from '@nestjs/common';
import { ErrorCode, type AuditAction } from '@beeana/shared';
import { AppException } from '../common/errors/app.exception.js';
import type { BookingStatus, Prisma } from '../generated/prisma/client.js';

/*
 * Các thao tác dùng chung khi đổi trạng thái booking.
 *
 * Mọi chuyển trạng thái đều khóa dòng Booking (SELECT … FOR UPDATE) rồi mới đọc trạng thái hiện tại.
 * Host chấp nhận, cron hết hạn và khách rút yêu cầu chạy đua nhau thì chỉ bên khóa trước làm được,
 * bên sau thấy trạng thái đã đổi và nhận BOOKING_STATUS_CONFLICT.
 */

type Tx = Prisma.TransactionClient;

/** Bên liên quan của booking: khách hoặc host. Người khác coi như booking không tồn tại. */
export type BookingParty = { guestId: string } | { hostId: string };

/** Khóa một booking; 404 nếu không có hoặc không thuộc `party` */
export async function lockBooking(tx: Tx, id: string, party?: BookingParty): Promise<BookingStatus> {
  const rows = !party
    ? await tx.$queryRaw<{ status: BookingStatus }[]>`
        SELECT "status" FROM "Booking" WHERE "id" = ${id}::uuid FOR UPDATE`
    : 'guestId' in party
      ? await tx.$queryRaw<{ status: BookingStatus }[]>`
          SELECT "status" FROM "Booking"
          WHERE "id" = ${id}::uuid AND "guestId" = ${party.guestId}::uuid FOR UPDATE`
      : await tx.$queryRaw<{ status: BookingStatus }[]>`
          SELECT "status" FROM "Booking"
          WHERE "id" = ${id}::uuid AND "hostId" = ${party.hostId}::uuid FOR UPDATE`;
  if (!rows[0]) {
    throw new NotFoundException();
  }
  return rows[0].status;
}

export function ensureBookingStatus(
  status: BookingStatus,
  allowed: readonly BookingStatus[],
  action: string,
): void {
  if (!allowed.includes(status)) {
    throw bookingStatusConflict(status, action);
  }
}

export function bookingStatusConflict(status: BookingStatus, action: string): AppException {
  return new AppException(
    ErrorCode.BOOKING_STATUS_CONFLICT,
    `Cannot ${action} a booking that is ${status}`,
    HttpStatus.CONFLICT,
  );
}

export function paymentExpired(): AppException {
  return new AppException(
    ErrorCode.BOOKING_PAYMENT_EXPIRED,
    'The time to pay for this booking has run out and the dates were released',
    HttpStatus.CONFLICT,
  );
}

/** Ghi lịch sử booking (trang admin dùng làm dòng thời gian). `actorId` null: do hệ thống (cron). */
export function auditBooking(
  tx: Tx,
  actorId: string | null,
  action: AuditAction,
  bookingId: string,
  metadata: Prisma.InputJsonObject = {},
) {
  return tx.auditLog.create({
    data: { actorId, action, entityType: 'Booking', entityId: bookingId, metadata },
  });
}

/** Lỗi của ràng buộc "Booking_no_overlap": hai booking giữ cùng một đêm */
export function isOverlapViolation(error: unknown): boolean {
  const cause = (error as { meta?: { driverAdapterError?: { cause?: { originalCode?: unknown } } } } | null)
    ?.meta?.driverAdapterError?.cause;
  return cause?.originalCode === '23P01';
}
