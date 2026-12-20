import { getTranslations } from "next-intl/server";
import { MessagesButton } from "@/components/messages/messages-button";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { getCurrentUserOrNull } from "@/lib/auth/session";
import { UserMenuDropdown, type UserMenuMode } from "./user-menu-dropdown";

/**
 * Góc phải header: tin nhắn (khu vực khách; khu vực chủ nhà có mục Hộp thư trên thanh điều hướng),
 * chuông thông báo và menu tài khoản khi đã đăng nhập, nút đăng nhập/đăng ký khi chưa.
 * Đọc phiên nên phải đặt trong <Suspense>.
 */
export async function UserMenu({ mode }: { mode: UserMenuMode }) {
  const user = await getCurrentUserOrNull();

  if (!user) {
    const t = await getTranslations("Header");
    return (
      <>
        <Link href="/login" className={buttonVariants({ variant: "outline" })}>
          {t("login")}
        </Link>
        <Link href="/signup" className={buttonVariants()}>
          {t("signup")}
        </Link>
      </>
    );
  }

  return (
    <>
      {mode === "guest" && <MessagesButton />}
      <NotificationBell />
      <UserMenuDropdown
        mode={mode}
        user={{
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          avatarUrl: user.avatarUrl,
          isAdmin: user.role === "ADMIN",
        }}
      />
    </>
  );
}
