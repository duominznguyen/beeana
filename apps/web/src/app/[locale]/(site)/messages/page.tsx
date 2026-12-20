import type { ConversationListItem, Paginated } from "@beeana/shared";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ConversationList } from "@/components/messages/conversation-list";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { serverApiFetch } from "@/lib/api/server";
import { requireUser } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("messages"), robots: { index: false } };
}

/** Hộp thư của khách: hội thoại với các chủ nhà, trước và sau khi đặt (G7) */
export default async function MessagesPage() {
  const t = await getTranslations("Messages");

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
      <Suspense fallback={<InboxSkeleton />}>
        <GuestInbox />
      </Suspense>
    </div>
  );
}

async function GuestInbox() {
  await requireUser("/messages");
  const [page, t] = await Promise.all([
    serverApiFetch<Paginated<ConversationListItem>>("/conversations?role=guest"),
    getTranslations("Messages"),
  ]);
  return (
    <ConversationList
      initial={page}
      role="guest"
      filter="all"
      emptyText={t("empty")}
      emptyAction={
        <Link href="/search" className={buttonVariants({ variant: "outline" })}>
          {t("startSearching")}
        </Link>
      }
    />
  );
}

function InboxSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden="true">
      <Skeleton className="h-24 w-full rounded-2xl" />
      <Skeleton className="h-24 w-full rounded-2xl" />
      <Skeleton className="h-24 w-full rounded-2xl" />
    </div>
  );
}
