import type { AuditAction } from "@beeana/shared";

/**
 * Hành động trong AuditLog → key dịch trong "Admin.audit" (next-intl không cho dấu chấm trong key).
 * Kiểu Record bắt buộc có nhãn cho mọi hành động trong AUDIT_ACTIONS.
 */
const AUDIT_KEYS = {
  "user.suspended": "user_suspended",
  "user.unsuspended": "user_unsuspended",
  "user.admin_granted": "user_admin_granted",
  "user.admin_revoked": "user_admin_revoked",
  "listing.submitted": "listing_submitted",
  "listing.approved": "listing_approved",
  "listing.rejected": "listing_rejected",
  "listing.suspended": "listing_suspended",
  "listing.restored": "listing_restored",
  "listing.unlisted": "listing_unlisted",
  "listing.relisted": "listing_relisted",
  "listing.published": "listing_published",
  "identity.approved": "identity_approved",
  "identity.rejected": "identity_rejected",
  "identity.document.viewed": "identity_document_viewed",
  "booking.created": "booking_created",
  "booking.payment_failed": "booking_payment_failed",
  "booking.confirmed": "booking_confirmed",
  "booking.requested": "booking_requested",
  "booking.accepted": "booking_accepted",
  "booking.declined": "booking_declined",
  "booking.withdrawn": "booking_withdrawn",
  "booking.cancelled_by_guest": "booking_cancelled_by_guest",
  "booking.cancelled_by_host": "booking_cancelled_by_host",
  "booking.completed": "booking_completed",
  "booking.expired": "booking_expired_payment",
  "payout.paid": "payout_paid",
  "payoutMethod.created": "payoutMethod_created",
  "payoutMethod.defaultChanged": "payoutMethod_defaultChanged",
  "payoutMethod.deleted": "payoutMethod_deleted",
  "superhost.granted": "superhost_granted",
  "superhost.revoked": "superhost_revoked",
  "setting.updated": "setting_updated",
  "amenity_group.created": "amenity_group_created",
  "amenity_group.updated": "amenity_group_updated",
  "amenity_group.deleted": "amenity_group_deleted",
  "amenity_group.reordered": "amenity_group_reordered",
  "amenity.created": "amenity_created",
  "amenity.updated": "amenity_updated",
  "amenity.deleted": "amenity_deleted",
  "amenity.reordered": "amenity_reordered",
  "report.dismissed": "report_dismissed",
  "report.content_hidden": "report_content_hidden",
  "report.user_suspended": "report_user_suspended",
  "review.hidden": "review_hidden",
  "review.restored": "review_restored",
  "message.hidden": "message_hidden",
  "message.restored": "message_restored",
} as const satisfies Record<AuditAction, string>;

export type AuditKey =
  | (typeof AUDIT_KEYS)[AuditAction]
  | "booking_expired_cancelled"
  | "booking_expired_superseded"
  | "booking_expired_host_response";

/** Booking hết hạn: tách theo giai đoạn và nguyên nhân (metadata.stage, metadata.reason là mã, không phải lời nhắn) */
const BOOKING_EXPIRED_KEYS = {
  expired: "booking_expired_payment",
  cancelled: "booking_expired_cancelled",
  superseded: "booking_expired_superseded",
  host_response: "booking_expired_host_response",
} as const satisfies Record<string, AuditKey>;

/** Key dịch của một dòng nhật ký; null với hành động lạ (dữ liệu cũ) */
export function auditKey(entry: {
  action: string;
  metadata: Record<string, unknown> | null;
}): AuditKey | null {
  if (entry.action === "booking.expired") {
    const cause = entry.metadata?.stage === "host_response" ? "host_response" : entry.metadata?.reason;
    return BOOKING_EXPIRED_KEYS[cause as keyof typeof BOOKING_EXPIRED_KEYS] ?? "booking_expired_payment";
  }
  return AUDIT_KEYS[entry.action as AuditAction] ?? null;
}

/** Lý do admin ghi kèm (từ chối, ẩn, khóa...), nếu có */
export function auditReason(entry: {
  action: string;
  metadata: Record<string, unknown> | null;
}): string | null {
  return entry.action !== "booking.expired" && typeof entry.metadata?.reason === "string"
    ? entry.metadata.reason
    : null;
}
