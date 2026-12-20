"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/host", key: "today", exact: true },
  { href: "/host/reservations", key: "reservations", exact: false },
  { href: "/host/listings", key: "listings", exact: false },
] as const;

/**
 * Điều hướng chính của khu vực chủ nhà: Hôm nay, Đặt phòng, Chỗ ở.
 * Không có `pathname` (lúc dựng khung tĩnh) thì không tô mục nào.
 */
export function HostNavLinks({ pathname }: { pathname?: string }) {
  const t = useTranslations("Host.nav");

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
              "rounded-full px-3 py-1.5 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
              active && "bg-muted text-foreground",
            )}
          >
            {t(item.key)}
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
