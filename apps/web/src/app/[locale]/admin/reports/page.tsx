import {
  REPORT_STATUSES,
  REPORT_TARGET_TYPES,
  adminReportsQuerySchema,
  type AdminReportListItem,
  type Paginated,
} from "@beeana/shared";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { StatusTabs } from "@/components/layout/status-tabs";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { serverApiFetch } from "@/lib/api/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("adminReports") };
}

type SearchParams = PageProps<"/[locale]/admin/reports">["searchParams"];

/** Hàng đợi báo cáo vi phạm (A7) */
export default async function AdminReportsPage({ searchParams }: { searchParams: SearchParams }) {
  const t = await getTranslations("AdminReports");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="max-w-3xl text-muted-foreground">{t("description")}</p>
      </div>
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <ReportQueue searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ReportQueue({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const status = adminReportsQuerySchema.shape.status.safeParse(first(params.status)).data ?? "OPEN";
  const type = adminReportsQuerySchema.shape.targetType.safeParse(first(params.type) || undefined).data;
  const cursor = adminReportsQuerySchema.shape.cursor.safeParse(first(params.cursor) || undefined).data;
  const query = new URLSearchParams({ status, ...(type && { targetType: type }), ...(cursor && { cursor }) });
  const [page, t, format] = await Promise.all([
    serverApiFetch<Paginated<AdminReportListItem>>(`/admin/reports?${query}`),
    getTranslations(),
    getFormatter(),
  ]);
  const filters = { status, ...(type && { type }) };

  return (
    <div className="flex flex-col gap-4">
      <StatusTabs
        pathname="/admin/reports"
        current={status}
        items={REPORT_STATUSES.map((value) => ({ value, label: t(`AdminReports.status.${value}`) }))}
        query={type ? { type } : {}}
        label={t("AdminReports.filter")}
      />
      <StatusTabs
        pathname="/admin/reports"
        param="type"
        current={type ?? ""}
        items={[
          { value: "", label: t("AdminReports.allTypes") },
          ...REPORT_TARGET_TYPES.map((value) => ({ value, label: t(`AdminReports.type.${value}`) })),
        ]}
        query={{ status }}
        label={t("AdminReports.typeFilter")}
      />
      {page.items.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-16 text-center text-muted-foreground">
          <p>{status === "OPEN" ? t("AdminReports.queueEmpty") : t("AdminReports.empty")}</p>
        </div>
      ) : (
        <div className="rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("AdminReports.columns.target")}</TableHead>
                <TableHead>{t("AdminReports.columns.reason")}</TableHead>
                <TableHead>{t("AdminReports.columns.reporter")}</TableHead>
                <TableHead>{t("AdminReports.columns.createdAt")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {page.items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="max-w-80">
                    <Link href={`/admin/reports/${item.id}`} className="flex flex-col gap-1 hover:underline">
                      <span className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary">{t(`AdminReports.type.${item.targetType}`)}</Badge>
                        {item.status === "OPEN" && item.openReportsOnTarget > 1 && (
                          <Badge variant="destructive">
                            {t("AdminReports.openCount", { count: item.openReportsOnTarget })}
                          </Badge>
                        )}
                        {item.action && (
                          <Badge variant="outline">{t(`AdminReports.action.${item.action}`)}</Badge>
                        )}
                      </span>
                      <span className="truncate font-medium">
                        {item.targetLabel ?? t("AdminReports.targetGone")}
                      </span>
                    </Link>
                  </TableCell>
                  <TableCell>{t(`Reports.reasons.${item.reason}`)}</TableCell>
                  <TableCell>
                    <span className="flex min-w-0 flex-col">
                      <span>
                        {t("Common.fullName", {
                          firstName: item.reporter.firstName,
                          lastName: item.reporter.lastName,
                        })}
                      </span>
                      <span className="truncate text-sm text-muted-foreground">{item.reporter.email}</span>
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {format.dateTime(new Date(item.createdAt), { dateStyle: "medium", timeStyle: "short" })}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <div className="flex justify-end gap-2">
        {cursor && (
          <Link
            href={{ pathname: "/admin/reports", query: filters }}
            className={buttonVariants({ variant: "ghost" })}
          >
            {t("Admin.users.firstPage")}
          </Link>
        )}
        {page.nextCursor && (
          <Link
            href={{ pathname: "/admin/reports", query: { ...filters, cursor: page.nextCursor } }}
            className={buttonVariants({ variant: "outline" })}
          >
            {t("Admin.users.nextPage")}
          </Link>
        )}
      </div>
    </div>
  );
}
