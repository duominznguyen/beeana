import type { NotificationDto, Paginated } from "@beeana/shared";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { NotificationList } from "@/components/notifications/notification-list";
import { Skeleton } from "@/components/ui/skeleton";
import { serverApiFetch } from "@/lib/api/server";
import { requireUser } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("notifications"), robots: { index: false } };
}

export default async function NotificationsPage() {
  const t = await getTranslations("Notifications");

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
      <Suspense
        fallback={
          <div className="flex flex-col gap-2" aria-hidden="true">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        }
      >
        <Notifications />
      </Suspense>
    </div>
  );
}

async function Notifications() {
  await requireUser("/notifications");
  const page = await serverApiFetch<Paginated<NotificationDto>>("/notifications");
  return <NotificationList initial={page} />;
}
