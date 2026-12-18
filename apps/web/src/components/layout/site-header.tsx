import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { Logo } from "./logo";
import { UserMenu } from "./user-menu";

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
          {/* Phần phụ thuộc phiên đăng nhập tải sau, phần còn lại của header nằm trong khung tĩnh */}
          <Suspense fallback={<Skeleton className="size-9 rounded-full" />}>
            <UserMenu mode="guest" />
          </Suspense>
        </nav>
      </div>
    </header>
  );
}
