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
  children?: ReactNode;
}

/** Header của khu vực chủ nhà và khu vực quản trị */
export async function AreaHeader({ label, mode, exit, children }: AreaHeaderProps) {
  const t = await getTranslations("Header");

  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <Link href={mode === "host" ? "/host" : "/admin"} aria-label={t("home")}>
            <Logo />
          </Link>
          <Badge variant="outline">{label}</Badge>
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
    </header>
  );
}
