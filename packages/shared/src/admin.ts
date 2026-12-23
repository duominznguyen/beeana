import { z } from 'zod';
import { dateField } from './listings.js';
import { paginationQuerySchema } from './pagination.js';
import { ValidationMessage as M } from './validation.js';

/*
 * Khu vực quản trị: trang tổng quan (A1) và nhật ký thao tác.
 */

// Tổng quan (A1)

export const adminDashboardQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
});
export type AdminDashboardQuery = z.infer<typeof adminDashboardQuerySchema>;

/**
 * Phí host theo tháng nhận phòng (giờ Việt Nam): "đã thu" khi ngày nhận phòng đã tới,
 * "dự kiến" với booking đã xác nhận mà chưa tới ngày nhận phòng.
 */
export interface FeeRevenueMonth {
  /** 1–12 */
  month: number;
  collected: number;
  expected: number;
}

export interface AdminDashboard {
  users: { total: number; newLast30Days: number };
  listings: { published: number; pendingReview: number };
  /** Booking đã được xác nhận (kể cả đã hoàn tất hoặc bị hủy sau đó) */
  bookings: { total: number; confirmedLast30Days: number };
  /** Việc đang chờ admin xử lý */
  pending: { listings: number; identityVerifications: number; reports: number };
  revenue: {
    year: number;
    /** Các năm có dữ liệu, mới nhất trước (luôn có năm hiện tại) */
    years: number[];
    currency: string;
    totals: { collected: number; expected: number };
    months: FeeRevenueMonth[];
  };
}

// Nhật ký thao tác

/** Mọi hành động được ghi vào AuditLog. Thêm hành động mới thì thêm vào đây (web bắt buộc có nhãn). */
export const AUDIT_ACTIONS = [
  'user.suspended',
  'user.unsuspended',
  'user.admin_granted',
  'user.admin_revoked',
  'listing.submitted',
  'listing.approved',
  'listing.rejected',
  'listing.suspended',
  'listing.restored',
  'listing.unlisted',
  'listing.relisted',
  'listing.published',
  'identity.approved',
  'identity.rejected',
  'identity.document.viewed',
  'booking.created',
  'booking.payment_failed',
  'booking.confirmed',
  'booking.requested',
  'booking.accepted',
  'booking.declined',
  'booking.withdrawn',
  'booking.cancelled_by_guest',
  'booking.cancelled_by_host',
  'booking.completed',
  'booking.expired',
  'payout.paid',
  'payoutMethod.created',
  'payoutMethod.defaultChanged',
  'payoutMethod.deleted',
  'superhost.granted',
  'superhost.revoked',
  'setting.updated',
  'amenity_group.created',
  'amenity_group.updated',
  'amenity_group.deleted',
  'amenity_group.reordered',
  'amenity.created',
  'amenity.updated',
  'amenity.deleted',
  'amenity.reordered',
  'report.dismissed',
  'report.content_hidden',
  'report.user_suspended',
  'review.hidden',
  'review.restored',
  'message.hidden',
  'message.restored',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const AUDIT_ENTITY_TYPES = [
  'User',
  'Listing',
  'IdentityVerification',
  'Booking',
  'PayoutMethod',
  'SystemSetting',
  'AmenityGroup',
  'Amenity',
  'Report',
  'Review',
  'Message',
] as const;
export type AuditEntityType = (typeof AUDIT_ENTITY_TYPES)[number];

export const auditLogQuerySchema = paginationQuerySchema
  .extend({
    action: z.enum(AUDIT_ACTIONS).optional(),
    entityType: z.enum(AUDIT_ENTITY_TYPES).optional(),
    /** Id của đối tượng; với cấu hình là key, vd "booking.hostFeeBps" */
    entityId: z.string().trim().min(1).max(100).optional(),
    actorId: z.uuid().optional(),
    /** Khoảng ngày theo giờ Việt Nam, tính cả hai đầu */
    from: dateField.optional(),
    to: dateField.optional(),
  })
  .refine((query) => !query.from || !query.to || query.from <= query.to, {
    path: ['to'],
    error: M.dateRangeInvalid,
  });
export type AuditLogQuery = z.infer<typeof auditLogQuerySchema>;

export interface AuditLogItem {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  actor: { id: string; firstName: string; lastName: string; email: string } | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
}
