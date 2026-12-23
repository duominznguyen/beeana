"use client";

import {
  CalendarCheckIcon,
  FlagIcon,
  HouseIcon,
  IdCardIcon,
  LayoutDashboardIcon,
  ListChecksIcon,
  ScrollTextIcon,
  SlidersHorizontalIcon,
  UsersIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { Link, usePathname } from "@/i18n/navigation";

const ITEMS = [
  { href: "/admin", key: "overview", icon: LayoutDashboardIcon },
  { href: "/admin/reports", key: "reports", icon: FlagIcon },
  { href: "/admin/listings", key: "listings", icon: HouseIcon },
  { href: "/admin/identity", key: "identity", icon: IdCardIcon },
  { href: "/admin/bookings", key: "bookings", icon: CalendarCheckIcon },
  { href: "/admin/users", key: "users", icon: UsersIcon },
  { href: "/admin/amenities", key: "amenities", icon: ListChecksIcon },
  { href: "/admin/settings", key: "settings", icon: SlidersHorizontalIcon },
  { href: "/admin/audit", key: "audit", icon: ScrollTextIcon },
] as const;

/** Màn hẹp: cuộn hàng menu ngang tới mục đang mở (vd "Nhật ký" nằm cuối hàng) */
function revealInRow(link: HTMLAnchorElement | null) {
  link?.scrollIntoView({ block: "nearest", inline: "nearest" });
}

/** Menu bên trái khu vực quản trị. Không có `pathname` (lúc dựng khung tĩnh) thì không tô mục nào. */
export function AdminNavLinks({ pathname }: { pathname?: string }) {
  const t = useTranslations("Admin.nav");

  return (
    <nav aria-label={t("label")} className="flex gap-1 overflow-x-auto md:flex-col">
      {ITEMS.map(({ href, key, icon: Icon }) => {
        const active =
          pathname !== undefined && (href === "/admin" ? pathname === href : pathname.startsWith(href));
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            ref={active ? revealInRow : undefined}
            className={cn(
              // Màn hẹp: menu là một hàng cuộn ngang, mỗi mục giữ trên một dòng
              "flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
              active && "bg-muted text-foreground",
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
            {t(key)}
          </Link>
        );
      })}
    </nav>
  );
}

export function AdminNav() {
  return <AdminNavLinks pathname={usePathname()} />;
}
