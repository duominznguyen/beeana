import type { AdminAuditEntry, AdminUserDetail } from "@beeana/shared";
import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense, type ReactNode } from "react";
import { UserActions } from "@/components/admin/user-actions";
import { RoleBadge, StatusBadge } from "@/components/admin/user-badges";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { UserAvatar } from "@/components/user-avatar";
import { Link } from "@/i18n/navigation";
import { ApiError } from "@/lib/api/client";
import { serverApiFetch } from "@/lib/api/server";
import { getCurrentUser } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("adminUsers") };
}

type Params = PageProps<"/[locale]/admin/users/[id]">["params"];

export default async function AdminUserPage({ params }: { params: Params }) {
  const t = await getTranslations("Admin.user");

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/admin/users"
        className="flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" aria-hidden="true" />
        {t("back")}
      </Link>
      <Suspense fallback={<DetailSkeleton />}>
        <UserDetail params={params} />
      </Suspense>
    </div>
  );
}

async function getUser(id: string) {
  try {
    return await serverApiFetch<AdminUserDetail>(`/admin/users/${encodeURIComponent(id)}`);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 400 || error.status === 404)) {
      notFound();
    }
    throw error;
  }
}

async function UserDetail({ params }: { params: Params }) {
  const { id } = await params;
  const [user, me, t, format] = await Promise.all([
    getUser(id),
    getCurrentUser(),
    getTranslations(),
    getFormatter(),
  ]);
  const fullName = t("Common.fullName", { firstName: user.firstName, lastName: user.lastName });
  const isSelf = me?.id === user.id;
  const dateTime = (value: string) => format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short" });
  const methods = [
    user.hasPassword && t("Admin.user.methodPassword"),
    user.googleLinked && t("Admin.user.methodGoogle"),
  ].filter(Boolean);

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <UserAvatar user={user} className="size-16 text-xl" />
          <div className="flex flex-col gap-1">
            <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold">
              {fullName}
              {isSelf && <Badge variant="outline">{t("Admin.user.you")}</Badge>}
            </h1>
            <p className="text-muted-foreground">{user.email}</p>
            <div className="flex gap-2">
              <RoleBadge role={user.role} />
              <StatusBadge status={user.status} />
            </div>
          </div>
        </div>
        {isSelf ? (
          <p className="max-w-xs text-sm text-muted-foreground">{t("Admin.user.self")}</p>
        ) : (
          <UserActions user={{ id: user.id, name: fullName, role: user.role, status: user.status }} />
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>{t("Admin.user.account")}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
            <Info label={t("Admin.user.email")}>
              {user.emailVerified ? t("Admin.user.emailVerified") : t("Admin.user.emailUnverified")}
            </Info>
            <Info label={t("Admin.user.identity")}>
              {user.identityVerified ? t("Admin.user.identityVerified") : t("Admin.user.identityUnverified")}
            </Info>
            <Info label={t("Admin.user.superhost")}>{user.isSuperhost ? t("Admin.user.yes") : t("Admin.user.no")}</Info>
            <Info label={t("Admin.user.signInMethods")}>{methods.join(", ") || "—"}</Info>
            <Info label={t("Admin.user.activeSessions")}>{user.activeSessions}</Info>
            <Info label={t("Admin.user.joined")}>{dateTime(user.createdAt)}</Info>
            <Info label={t("Admin.user.lastLogin")}>
              {user.lastLoginAt ? dateTime(user.lastLoginAt) : t("Admin.users.never")}
            </Info>
            <Info label={t("Admin.user.bio")} wide>
              <span className="whitespace-pre-line">{user.bio || "—"}</span>
            </Info>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>{t("Admin.user.history")}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {user.history.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("Admin.user.historyEmpty")}</p>
          ) : (
            <ol className="flex flex-col gap-4">
              {user.history.map((entry) => (
                <HistoryItem key={entry.id} entry={entry} when={dateTime(entry.createdAt)} />
              ))}
            </ol>
          )}
        </CardContent>
      </Card>
    </>
  );
}

function Info({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}

const AUDIT_KEYS = {
  "user.suspended": "user_suspended",
  "user.unsuspended": "user_unsuspended",
  "user.admin_granted": "user_admin_granted",
  "user.admin_revoked": "user_admin_revoked",
} as const;

async function HistoryItem({ entry, when }: { entry: AdminAuditEntry; when: string }) {
  const t = await getTranslations();
  const key = AUDIT_KEYS[entry.action as keyof typeof AUDIT_KEYS];
  const reason = typeof entry.metadata?.reason === "string" ? entry.metadata.reason : null;
  const actor = entry.actor
    ? t("Admin.user.by", {
        name: t("Common.fullName", { firstName: entry.actor.firstName, lastName: entry.actor.lastName }),
      })
    : entry.metadata?.via === "cli"
      ? t("Admin.user.byCli")
      : null;

  return (
    <li className="flex flex-col gap-0.5 border-l-2 pl-4">
      <p className="font-medium">
        {key ? t(`Admin.audit.${key}`) : t("Admin.audit.unknown", { action: entry.action })}
        {actor && <span className="font-normal text-muted-foreground"> · {actor}</span>}
      </p>
      {reason && <p className="text-sm">{t("Admin.user.reason", { reason })}</p>}
      <p className="text-sm text-muted-foreground">{when}</p>
    </li>
  );
}

function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <div className="flex items-center gap-4">
        <Skeleton className="size-16 rounded-full" />
        <div className="flex flex-col gap-2">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-40" />
        </div>
      </div>
      <Skeleton className="h-56 rounded-xl" />
      <Skeleton className="h-40 rounded-xl" />
    </div>
  );
}
