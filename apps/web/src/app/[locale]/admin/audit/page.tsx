import {
  AUDIT_ENTITY_TYPES,
  auditLogQuerySchema,
  type AuditEntityType,
  type AuditLogItem,
  type Paginated,
} from "@beeana/shared";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AuditFilters } from "@/components/admin/audit-filters";
import { auditKey, auditReason } from "@/components/admin/audit-labels";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { serverApiFetch } from "@/lib/api/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("adminAudit") };
}

type SearchParams = PageProps<"/[locale]/admin/audit">["searchParams"];

/** Nhật ký thao tác: mới nhất trước, lọc theo hành động, đối tượng, người làm và khoảng ngày */
export default async function AdminAuditPage({ searchParams }: { searchParams: SearchParams }) {
  const t = await getTranslations("AdminAudit");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="max-w-3xl text-muted-foreground">{t("description")}</p>
      </div>
      <Suspense fallback={<Skeleton className="h-24 rounded-xl" />}>
        <AuditFilters />
      </Suspense>
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <AuditLog searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

/** Trang quản trị của từng loại đối tượng; loại không có trang riêng thì không có link */
function entityHref(item: AuditLogItem): string | null {
  switch (item.entityType) {
    case "User":
      return `/admin/users/${item.entityId}`;
    case "Listing":
      return `/admin/listings/${item.entityId}`;
    case "Booking":
      return `/admin/bookings/${item.entityId}`;
    case "IdentityVerification":
      return `/admin/identity/${item.entityId}`;
    case "Report":
      return `/admin/reports/${item.entityId}`;
    case "SystemSetting":
      return "/admin/settings";
    case "Amenity":
    case "AmenityGroup":
      return "/admin/amenities";
    default:
      return null;
  }
}

async function AuditLog({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const raw = Object.fromEntries(
    Object.entries(params).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]),
  );
  // Tham số sai (vd sửa tay trên URL) thì bỏ qua thay vì báo lỗi
  const fields = auditLogQuerySchema.safeParse(raw).data ?? { limit: 20 };
  const query = new URLSearchParams(
    Object.entries(fields)
      .filter(([key, value]) => value !== undefined && key !== "limit")
      .map(([key, value]) => [key, String(value)]),
  );
  const [page, t, format] = await Promise.all([
    serverApiFetch<Paginated<AuditLogItem>>(`/admin/audit-logs?${query}`),
    getTranslations(),
    getFormatter(),
  ]);
  const filters = Object.fromEntries([...query.entries()].filter(([key]) => key !== "cursor"));

  if (page.items.length === 0) {
    return (
      <p className="rounded-xl border border-dashed px-6 py-16 text-center text-muted-foreground">
        {t("AdminAudit.empty")}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("AdminAudit.columns.time")}</TableHead>
              <TableHead>{t("AdminAudit.columns.actor")}</TableHead>
              <TableHead>{t("AdminAudit.columns.action")}</TableHead>
              <TableHead>{t("AdminAudit.columns.entity")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {page.items.map((item) => {
              const key = auditKey(item);
              const reason = auditReason(item);
              const href = entityHref(item);
              const entityLabel = (AUDIT_ENTITY_TYPES as readonly string[]).includes(item.entityType)
                ? t(`AdminAudit.entities.${item.entityType as AuditEntityType}`)
                : item.entityType;
              return (
                <TableRow key={item.id} className="align-top">
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {format.dateTime(new Date(item.createdAt), { dateStyle: "medium", timeStyle: "medium" })}
                  </TableCell>
                  <TableCell>
                    {item.actor ? (
                      <span className="flex min-w-0 flex-col">
                        <Link href={`/admin/users/${item.actor.id}`} className="font-medium hover:underline">
                          {t("Common.fullName", {
                            firstName: item.actor.firstName,
                            lastName: item.actor.lastName,
                          })}
                        </Link>
                        <span className="truncate text-xs text-muted-foreground">{item.actor.email}</span>
                        <Link
                          href={{ pathname: "/admin/audit", query: { actorId: item.actor.id } }}
                          className="w-fit text-xs text-muted-foreground underline-offset-4 hover:underline"
                        >
                          {t("AdminAudit.onlyActor")}
                        </Link>
                      </span>
                    ) : (
                      <span className="text-muted-foreground">
                        {item.metadata?.via === "cli" ? t("Admin.audit.byCli") : t("AdminAudit.system")}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="max-w-96">
                    <span className="flex flex-col gap-1">
                      <span className="font-medium">
                        {key ? t(`Admin.audit.${key}`) : t("Admin.audit.unknown", { action: item.action })}
                      </span>
                      {reason && <span className="text-sm">{t("Admin.audit.reason", { reason })}</span>}
                      {item.metadata && Object.keys(item.metadata).length > 0 && (
                        <details className="text-xs text-muted-foreground">
                          <summary className="w-fit cursor-pointer underline-offset-4 hover:underline">
                            {t("AdminAudit.details")}
                          </summary>
                          <pre className="mt-1 max-h-60 overflow-auto rounded-md bg-muted p-2 whitespace-pre-wrap [overflow-wrap:anywhere]">
                            {JSON.stringify(item.metadata, null, 2)}
                          </pre>
                          {item.ipAddress && (
                            <p className="mt-1">{t("AdminAudit.ip", { ip: item.ipAddress })}</p>
                          )}
                        </details>
                      )}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className="flex min-w-0 flex-col">
                      {href ? (
                        <Link href={href} className="font-medium hover:underline">
                          {entityLabel}
                        </Link>
                      ) : (
                        <span className="font-medium">{entityLabel}</span>
                      )}
                      <code className="truncate text-xs text-muted-foreground" title={item.entityId}>
                        {item.entityId}
                      </code>
                      <Link
                        href={{
                          pathname: "/admin/audit",
                          query: { entityType: item.entityType, entityId: item.entityId },
                        }}
                        className="w-fit text-xs text-muted-foreground underline-offset-4 hover:underline"
                      >
                        {t("AdminAudit.onlyEntity")}
                      </Link>
                    </span>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <div className="flex justify-end gap-2">
        {fields.cursor && (
          <Link
            href={{ pathname: "/admin/audit", query: filters }}
            className={buttonVariants({ variant: "ghost" })}
          >
            {t("Admin.users.firstPage")}
          </Link>
        )}
        {page.nextCursor && (
          <Link
            href={{ pathname: "/admin/audit", query: { ...filters, cursor: page.nextCursor } }}
            className={buttonVariants({ variant: "outline" })}
          >
            {t("Admin.users.nextPage")}
          </Link>
        )}
      </div>
    </div>
  );
}
