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
} as const;

/** Lịch sử thao tác trên một đối tượng (user, listing...), mới nhất trước */
export async function AuditHistory({ entries }: { entries: AdminAuditEntry[] }) {
  const [t, format] = await Promise.all([getTranslations(), getFormatter()]);

  if (entries.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("Admin.audit.empty")}</p>;
  }

  return (
    <ol className="flex flex-col gap-4">
      {entries.map((entry) => {
        const key = AUDIT_KEYS[entry.action as keyof typeof AUDIT_KEYS];
        const reason = typeof entry.metadata?.reason === "string" ? entry.metadata.reason : null;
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
