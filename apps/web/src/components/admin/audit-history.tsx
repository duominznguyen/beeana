import type { AdminAuditEntry } from "@beeana/shared";
import { getFormatter, getTranslations } from "next-intl/server";
import { auditKey, auditReason } from "./audit-labels";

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
        const reason = auditReason(entry);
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
