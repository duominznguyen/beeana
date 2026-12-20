import type { AdminAuditEntry } from "@beeana/shared";
import { getFormatter, getTranslations } from "next-intl/server";

/** Hành động trong AuditLog → key dịch (next-intl không cho dấu chấm trong key) */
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
} as const;

/** Booking hết hạn: tách theo giai đoạn và nguyên nhân (metadata.stage, metadata.reason là mã, không phải lời nhắn) */
const BOOKING_EXPIRED_KEYS = {
  expired: "booking_expired_payment",
  cancelled: "booking_expired_cancelled",
  superseded: "booking_expired_superseded",
  host_response: "booking_expired_host_response",
} as const;

function auditKey(entry: AdminAuditEntry) {
  if (entry.action === "booking.expired") {
    const cause = entry.metadata?.stage === "host_response" ? "host_response" : entry.metadata?.reason;
    return BOOKING_EXPIRED_KEYS[cause as keyof typeof BOOKING_EXPIRED_KEYS] ?? "booking_expired_payment";
  }
  return AUDIT_KEYS[entry.action as keyof typeof AUDIT_KEYS];
}

/** Lịch sử thao tác trên một đối tượng (user, listing...), mới nhất trước */
export async function AuditHistory({ entries }: { entries: AdminAuditEntry[] }) {
  const [t, format] = await Promise.all([getTranslations(), getFormatter()]);

  if (entries.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("Admin.audit.empty")}</p>;
  }

  return (
    <ol className="flex flex-col gap-4">
      {entries.map((entry) => {
        const key = auditKey(entry);
        const reason =
          entry.action !== "booking.expired" && typeof entry.metadata?.reason === "string"
            ? entry.metadata.reason
            : null;
        const actor = entry.actor
          ? t("Admin.audit.by", {
              name: t("Common.fullName", { firstName: entry.actor.firstName, lastName: entry.actor.lastName }),
            })
          : entry.metadata?.via === "cli"
            ? t("Admin.audit.byCli")
            : null;
        return (
          <li key={entry.id} className="flex flex-col gap-0.5 border-l-2 pl-4">
            <p className="font-medium">
              {key ? t(`Admin.audit.${key}`) : t("Admin.audit.unknown", { action: entry.action })}
              {actor && <span className="font-normal text-muted-foreground"> · {actor}</span>}
            </p>
            {reason && <p className="text-sm">{t("Admin.audit.reason", { reason })}</p>}
            <p className="text-sm text-muted-foreground">
              {format.dateTime(new Date(entry.createdAt), { dateStyle: "medium", timeStyle: "short" })}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
