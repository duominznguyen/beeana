"use client";

import { useTranslations } from "next-intl";
import { UnreadBadge } from "@/components/messages/unread-badge";
import { Link, usePathname } from "@/i18n/navigation";
import { useUnreadConversations } from "@/lib/messages/unread-store";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/host", key: "today", exact: true },
  { href: "/host/inbox", key: "inbox", exact: false },
  { href: "/host/reservations", key: "reservations", exact: false },
  { href: "/host/listings", key: "listings", exact: false },
  { href: "/host/earnings", key: "earnings", exact: false },
] as const;

/**
 * Điều hướng chính của khu vực chủ nhà: Hôm nay, Hộp thư (kèm số hội thoại chưa đọc), Đặt phòng, Chỗ ở, Thu nhập.
 * Không có `pathname` (lúc dựng khung tĩnh) thì không tô mục nào.
 */
export function HostNavLinks({ pathname }: { pathname?: string }) {
  const t = useTranslations("Host.nav");
  const unread = useUnreadConversations();

  return (
    <nav aria-label={t("label")} className="flex items-center gap-1">
      {ITEMS.map((item) => {
        const active =
          pathname !== undefined &&
          (item.exact
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`));
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
              active && "bg-muted text-foreground",
            )}
          >
            {t(item.key)}
            {item.key === "inbox" && <UnreadBadge count={unread.host} />}
          </Link>
        );
      })}
    </nav>
  );
}

/** Đọc URL hiện tại nên phải đặt trong <Suspense> (fallback: HostNavLinks không có pathname) */
export function HostNav() {
  return <HostNavLinks pathname={usePathname()} />;
}
