import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { Logo } from "./logo";

// Các trang đăng nhập, đăng ký và trang dành cho host được làm ở GĐ 1 (docs/ROADMAP.md)
export async function SiteHeader() {
  const t = await getTranslations("Header");

  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" aria-label={t("home")}>
          <Logo />
        </Link>
        <nav className="flex items-center gap-1 sm:gap-2">
          <Link
            href="/host"
            className={buttonVariants({ variant: "ghost", className: "hidden md:inline-flex" })}
          >
            {t("becomeHost")}
          </Link>
          <Link href="/login" className={buttonVariants({ variant: "outline" })}>
            {t("login")}
          </Link>
          <Link href="/signup" className={buttonVariants()}>
            {t("signup")}
          </Link>
        </nav>
      </div>
    </header>
  );
}
