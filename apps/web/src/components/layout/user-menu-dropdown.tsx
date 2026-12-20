"use client";

import {
  ArrowLeftRightIcon,
  CalendarCheckIcon,
  HeartIcon,
  LogOutIcon,
  LuggageIcon,
  MessageCircleIcon,
  ShieldIcon,
  UserIcon,
  UserRoundSearchIcon,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuLinkItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { UnreadBadge } from "@/components/messages/unread-badge";
import { UserAvatar } from "@/components/user-avatar";
import { Link } from "@/i18n/navigation";
import { apiFetch } from "@/lib/api/client";
import { hardNavigate } from "@/lib/auth/redirect";
import { useUnreadConversations } from "@/lib/messages/unread-store";

/** Khu vực đang xem, để menu đưa ra lối chuyển sang khu vực khác */
export type UserMenuMode = "guest" | "host" | "admin";

interface UserMenuDropdownProps {
  mode: UserMenuMode;
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    avatarUrl: string | null;
    isAdmin: boolean;
  };
}

export function UserMenuDropdown({ mode, user }: UserMenuDropdownProps) {
  const t = useTranslations("UserMenu");
  const tHeader = useTranslations("Header");
  const tCommon = useTranslations("Common");
  const locale = useLocale();
  const [signingOut, setSigningOut] = useState(false);
  const unread = useUnreadConversations();

  async function signOut() {
    setSigningOut(true);
    // Đăng xuất luôn thành công phía API; lỗi mạng thì vẫn về trang chủ
    await apiFetch("/auth/sign-out", { method: "POST" }).catch(() => undefined);
    await hardNavigate(`/${locale}`);
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-lg"
            className="rounded-full"
            aria-label={tHeader("openUserMenu")}
          />
        }
      >
        <UserAvatar user={user} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex flex-col gap-0.5">
            <span className="truncate text-sm text-foreground">
              {tCommon("fullName", { firstName: user.firstName, lastName: user.lastName })}
            </span>
            <span className="truncate font-normal">{user.email}</span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLinkItem render={<Link href="/account" />}>
          <UserIcon />
          {t("account")}
        </DropdownMenuLinkItem>
        <DropdownMenuLinkItem render={<Link href={`/users/${user.id}`} />}>
          <UserRoundSearchIcon />
          {t("profile")}
        </DropdownMenuLinkItem>
        {mode === "host" ? (
          <DropdownMenuLinkItem render={<Link href="/host/reservations" />}>
            <CalendarCheckIcon />
            {t("reservations")}
          </DropdownMenuLinkItem>
        ) : (
          <DropdownMenuLinkItem render={<Link href="/trips" />}>
            <LuggageIcon />
            {t("trips")}
          </DropdownMenuLinkItem>
        )}
        {mode === "host" ? (
          <DropdownMenuLinkItem render={<Link href="/host/inbox" />}>
            <MessageCircleIcon />
            {t("inbox")}
            <UnreadBadge count={unread.host} className="ml-auto" />
          </DropdownMenuLinkItem>
        ) : (
          <DropdownMenuLinkItem render={<Link href="/messages" />}>
            <MessageCircleIcon />
            {t("messages")}
            <UnreadBadge count={unread.guest} className="ml-auto" />
          </DropdownMenuLinkItem>
        )}
        <DropdownMenuLinkItem render={<Link href="/wishlists" />}>
          <HeartIcon />
          {t("wishlists")}
        </DropdownMenuLinkItem>
        {mode === "host" ? (
          <DropdownMenuLinkItem render={<Link href="/" />}>
            <ArrowLeftRightIcon />
            {t("guestMode")}
          </DropdownMenuLinkItem>
        ) : (
          <DropdownMenuLinkItem render={<Link href="/host" />}>
            <ArrowLeftRightIcon />
            {t("hostMode")}
          </DropdownMenuLinkItem>
        )}
        {user.isAdmin && mode !== "admin" && (
          <DropdownMenuLinkItem render={<Link href="/admin" />}>
            <ShieldIcon />
            {t("admin")}
          </DropdownMenuLinkItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={signOut} disabled={signingOut}>
          <LogOutIcon />
          {t("signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
