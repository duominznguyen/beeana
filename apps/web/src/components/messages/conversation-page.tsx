import {
  conversationPath,
  type ConversationDetail,
  type ConversationRole,
  type MessageDto,
  type Paginated,
} from "@beeana/shared";
import { notFound, unstable_rethrow } from "next/navigation";
import { getLocale } from "next-intl/server";
import { Skeleton } from "@/components/ui/skeleton";
import { redirect } from "@/i18n/navigation";
import { ApiError } from "@/lib/api/client";
import { serverApiFetch } from "@/lib/api/server";
import { requireUser } from "@/lib/auth/session";
import { ConversationThread } from "./conversation-thread";

/**
 * Nội dung trang hội thoại, dùng chung cho hộp thư khách và hộp thư host. Mở nhầm hộp thư
 * (vd link của host khi mình là khách của hội thoại) thì chuyển sang đúng trang. Đọc phiên nên phải
 * nằm trong <Suspense>.
 */
export async function ConversationPage({ id, role }: { id: string; role: ConversationRole }) {
  await requireUser(conversationPath(role, id));
  let conversation: ConversationDetail;
  let page: Paginated<MessageDto>;
  try {
    [conversation, page] = await Promise.all([
      serverApiFetch<ConversationDetail>(`/conversations/${encodeURIComponent(id)}`),
      serverApiFetch<Paginated<MessageDto>>(`/conversations/${encodeURIComponent(id)}/messages`),
    ]);
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof ApiError && (error.status === 400 || error.status === 404)) {
      notFound();
    }
    throw error;
  }
  if (conversation.role !== role) {
    const locale = await getLocale();
    return redirect({ href: conversationPath(conversation.role, id), locale });
  }
  return <ConversationThread key={conversation.id} conversation={conversation} initial={page} />;
}

export function ConversationSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden="true">
      <div className="flex items-center gap-3 border-b pb-4">
        <Skeleton className="size-10 rounded-full" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-4 w-56" />
        </div>
      </div>
      <Skeleton className="h-[60dvh] min-h-72 rounded-2xl" />
      <Skeleton className="h-11 rounded-lg" />
    </div>
  );
}
