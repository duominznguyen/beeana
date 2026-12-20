import { getTranslations } from "next-intl/server";
import { Suspense, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { Logo } from "./logo";
import { UserMenu } from "./user-menu";
import type { UserMenuMode } from "./user-menu-dropdown";

interface AreaHeaderProps {
  /** Nhãn khu vực cạnh logo, vd "Chủ nhà" */
  label: string;
  mode: Exclude<UserMenuMode, "guest">;
  /** Link chuyển về khu vực khách */
  exit: { href: string; label: string };
  /** Điều hướng của khu vực: cạnh logo trên màn hình rộng, thành hàng riêng bên dưới trên màn hình hẹp */
  nav?: ReactNode;
  children?: ReactNode;
}

/** Header của khu vực chủ nhà và khu vực quản trị */
export async function AreaHeader({ label, mode, exit, nav, children }: AreaHeaderProps) {
  const t = await getTranslations("Header");

  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <Link href={mode === "host" ? "/host" : "/admin"} aria-label={t("home")}>
            <Logo />
          </Link>
          <Badge variant="outline">{label}</Badge>
          {nav && <div className="ml-2 hidden lg:block">{nav}</div>}
          {children}
        </div>
        <nav className="flex items-center gap-1 sm:gap-2">
          <Link href={exit.href} className={buttonVariants({ variant: "ghost", className: "hidden md:inline-flex" })}>
            {exit.label}
          </Link>
          <Suspense fallback={<Skeleton className="size-9 rounded-full" />}>
            <UserMenu mode={mode} />
          </Suspense>
        </nav>
      </div>
      {nav && (
        <div className="border-t lg:hidden">
          <div className="mx-auto w-full max-w-7xl overflow-x-auto px-4 py-2 sm:px-6">{nav}</div>
        </div>
      )}
    </header>
  );
}
