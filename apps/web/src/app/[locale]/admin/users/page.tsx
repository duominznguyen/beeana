import {
  adminUsersQuerySchema,
  type AdminUserListItem,
  type AdminUsersQuery,
  type Paginated,
} from "@beeana/shared";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { RoleBadge, StatusBadge } from "@/components/admin/user-badges";
import { UserFilters } from "@/components/admin/user-filters";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { UserAvatar } from "@/components/user-avatar";
import { Link } from "@/i18n/navigation";
import { serverApiFetch } from "@/lib/api/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("adminUsers") };
}

type SearchParams = PageProps<"/[locale]/admin/users">["searchParams"];

export default async function AdminUsersPage({ searchParams }: { searchParams: SearchParams }) {
  const t = await getTranslations("Admin.users");

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
      <Suspense fallback={<Skeleton className="h-14" />}>
        <UserFilters />
      </Suspense>
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <UsersTable searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

/** Điều kiện lọc hợp lệ trên URL; tham số sai thì bỏ qua thay vì báo lỗi */
function parseFilters(params: Awaited<SearchParams>): Omit<AdminUsersQuery, "limit"> {
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const filters: Omit<AdminUsersQuery, "limit"> = {};
  for (const key of ["q", "role", "status", "cursor"] as const) {
    const parsed = adminUsersQuerySchema.shape[key].safeParse(first(params[key]) || undefined);
    if (parsed.success && parsed.data !== undefined) {
      Object.assign(filters, { [key]: parsed.data });
    }
  }
  return filters;
}

async function UsersTable({ searchParams }: { searchParams: SearchParams }) {
  const filters = parseFilters(await searchParams);
  const query = new URLSearchParams(filters as Record<string, string>);
  const [page, t, format] = await Promise.all([
    serverApiFetch<Paginated<AdminUserListItem>>(`/admin/users?${query}`),
    getTranslations(),
    getFormatter(),
  ]);
  const { cursor, ...withoutCursor } = filters;

  if (page.items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-16 text-center text-muted-foreground">
        <p>{t("Admin.users.empty")}</p>
        {cursor && (
          <Link href={{ pathname: "/admin/users", query: withoutCursor }} className={buttonVariants({ variant: "outline" })}>
            {t("Admin.users.firstPage")}
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("Admin.users.user")}</TableHead>
              <TableHead>{t("Admin.users.role")}</TableHead>
              <TableHead>{t("Admin.users.status")}</TableHead>
              <TableHead>{t("Admin.users.joined")}</TableHead>
              <TableHead>{t("Admin.users.lastLogin")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {page.items.map((user) => (
              <TableRow key={user.id}>
                <TableCell>
                  <Link href={`/admin/users/${user.id}`} className="flex items-center gap-3 hover:underline">
                    <UserAvatar user={user} />
                    <span className="flex min-w-0 flex-col">
                      <span className="font-medium">
                        {t("Common.fullName", { firstName: user.firstName, lastName: user.lastName })}
                      </span>
                      <span className="truncate text-muted-foreground">{user.email}</span>
                    </span>
                  </Link>
                </TableCell>
                <TableCell>
                  <RoleBadge role={user.role} />
                </TableCell>
                <TableCell>
                  <div className="flex flex-col items-start gap-1">
                    <StatusBadge status={user.status} />
                    {!user.emailVerified && (
                      <span className="text-xs text-muted-foreground">{t("Admin.users.emailUnverified")}</span>
                    )}
                  </div>
                </TableCell>
                <TableCell>{format.dateTime(new Date(user.createdAt), { dateStyle: "medium" })}</TableCell>
                <TableCell className="text-muted-foreground">
                  {user.lastLoginAt
                    ? format.dateTime(new Date(user.lastLoginAt), { dateStyle: "medium", timeStyle: "short" })
                    : t("Admin.users.never")}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <div className="flex justify-end gap-2">
        {cursor && (
          <Link href={{ pathname: "/admin/users", query: withoutCursor }} className={buttonVariants({ variant: "ghost" })}>
            {t("Admin.users.firstPage")}
          </Link>
        )}
        {page.nextCursor && (
          <Link
            href={{ pathname: "/admin/users", query: { ...withoutCursor, cursor: page.nextCursor } }}
            className={buttonVariants({ variant: "outline" })}
          >
            {t("Admin.users.nextPage")}
          </Link>
        )}
      </div>
    </div>
  );
}
