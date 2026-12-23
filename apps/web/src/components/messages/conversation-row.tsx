"use client";

import { conversationPath, type ConversationListItem } from "@beeana/shared";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { UserAvatar } from "@/components/user-avatar";
import { Link } from "@/i18n/navigation";
import { formatStayRange } from "@/lib/format/stay-range";
import { cn } from "@/lib/utils";
import { StageBadge } from "./stage-badge";
import { useSystemMessageText } from "./use-system-message-text";

/** Một hội thoại trong hộp thư: người bên kia, chỗ ở, tin cuối, giai đoạn, chưa đọc */
export function ConversationRow({ conversation }: { conversation: ConversationListItem }) {
  const t = useTranslations("Messages");
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const systemText = useSystemMessageText();
  const { role, counterpart, listing, lastMessage, booking, unread } = conversation;

  const preview =
    lastMessage.type === "SYSTEM"
      ? systemText(lastMessage.data, role, counterpart.firstName)
      : lastMessage.hidden
        ? t("hiddenMessage")
        : lastMessage.sender === role
          ? t("you", { text: lastMessage.body })
          : lastMessage.body;

  return (
    <Link
      href={conversationPath(role, conversation.id)}
      className={cn(
        "flex items-start gap-3 rounded-2xl border p-4 outline-none transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50",
        unread && "border-primary/40 bg-accent/30",
      )}
    >
      <span className="relative shrink-0">
        <UserAvatar user={counterpart} className="size-12" />
        {listing.coverPhotoUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- ảnh từ kho file
          <img
            src={listing.coverPhotoUrl}
            alt=""
            loading="lazy"
            decoding="async"
            className="absolute -right-1 -bottom-1 size-6 rounded-md border-2 border-background object-cover"
          />
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-baseline justify-between gap-3">
          <span className={cn("truncate", unread ? "font-semibold" : "font-medium")}>
            {counterpart.firstName}
          </span>
          <time dateTime={lastMessage.createdAt} className="shrink-0 text-xs text-muted-foreground">
            {format.relativeTime(new Date(lastMessage.createdAt), now)}
          </time>
        </span>
        <span className="truncate text-sm text-muted-foreground">
          {listing.title}
          {booking && ` · ${formatStayRange(format, booking.checkIn, booking.checkOut)}`}
        </span>
        <span className="mt-1 flex items-center gap-2">
          <span
            className={cn(
              "line-clamp-1 flex-1 text-sm [overflow-wrap:anywhere]",
              unread ? "font-medium text-foreground" : "text-muted-foreground",
            )}
          >
            {preview}
          </span>
          <StageBadge stage={conversation.stage} />
          {unread && (
            <span className="size-2 shrink-0 rounded-full bg-primary">
              <span className="sr-only">{t("unread")}</span>
            </span>
          )}
        </span>
      </span>
    </Link>
  );
}
