import {
  IDENTITY_STATUSES,
  adminIdentityQuerySchema,
  type AdminIdentityListItem,
  type Paginated,
} from "@beeana/shared";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { StatusTabs } from "@/components/layout/status-tabs";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { UserAvatar } from "@/components/user-avatar";
import { Link } from "@/i18n/navigation";
import { serverApiFetch } from "@/lib/api/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("adminIdentity") };
}

type SearchParams = PageProps<"/[locale]/admin/identity">["searchParams"];

export default async function AdminIdentityPage({ searchParams }: { searchParams: SearchParams }) {
  const t = await getTranslations("Admin.identity");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-muted-foreground">{t("description")}</p>
      </div>
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <IdentityQueue searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function IdentityQueue({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const status = adminIdentityQuerySchema.shape.status.safeParse(first(params.status)).data ?? "PENDING";
  const cursor = adminIdentityQuerySchema.shape.cursor.safeParse(first(params.cursor) || undefined).data;
  const query = new URLSearchParams({ status, ...(cursor && { cursor }) });
  const [page, t, format] = await Promise.all([
    serverApiFetch<Paginated<AdminIdentityListItem>>(`/admin/identity-verifications?${query}`),
    getTranslations(),
    getFormatter(),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <StatusTabs
        pathname="/admin/identity"
        current={status}
        items={IDENTITY_STATUSES.map((value) => ({ value, label: t(`Admin.identity.status.${value}`) }))}
        label={t("Admin.identity.filter")}
      />
      {page.items.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-16 text-center text-muted-foreground">
          <p>{status === "PENDING" ? t("Admin.identity.queueEmpty") : t("Admin.identity.empty")}</p>
        </div>
      ) : (
        <div className="rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("Admin.identity.user")}</TableHead>
                <TableHead>{t("Admin.identity.document")}</TableHead>
                <TableHead>{t("Admin.identity.submitted")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {page.items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    <Link href={`/admin/identity/${item.id}`} className="flex items-center gap-3 hover:underline">
                      <UserAvatar user={item.user} />
                      <span className="flex min-w-0 flex-col">
                        <span className="font-medium">
                          {t("Common.fullName", { firstName: item.user.firstName, lastName: item.user.lastName })}
                        </span>
                        <span className="truncate text-muted-foreground">{item.user.email}</span>
                      </span>
                    </Link>
                  </TableCell>
                  <TableCell>{t(`Identity.documentType.${item.documentType}`)}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {format.dateTime(new Date(item.submittedAt), { dateStyle: "medium", timeStyle: "short" })}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <div className="flex justify-end gap-2">
        {cursor && (
          <Link href={{ pathname: "/admin/identity", query: { status } }} className={buttonVariants({ variant: "ghost" })}>
            {t("Admin.users.firstPage")}
          </Link>
        )}
        {page.nextCursor && (
          <Link
            href={{ pathname: "/admin/identity", query: { status, cursor: page.nextCursor } }}
            className={buttonVariants({ variant: "outline" })}
          >
            {t("Admin.users.nextPage")}
          </Link>
        )}
      </div>
    </div>
  );
}
