import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense, type ReactNode } from "react";
import { AdminNav, AdminNavLinks } from "@/components/admin/admin-nav";
import { AreaHeader } from "@/components/layout/area-header";
import { Skeleton } from "@/components/ui/skeleton";
import { requireAdmin } from "@/lib/auth/session";
import { MAIN_CONTENT_ID } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata");
  return {
    title: { default: t("pages.admin"), template: t("titleTemplate") },
    robots: { index: false, follow: false },
  };
}

/** Khu vực quản trị (A2). Chỉ admin; API vẫn tự kiểm tra quyền ở từng request. */
export default async function AdminLayout({ children }: LayoutProps<"/[locale]/admin">) {
  const t = await getTranslations("Admin");

  return (
    <>
      <AreaHeader label={t("title")} mode="admin" exit={{ href: "/", label: t("nav.backToSite") }} />
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 md:flex-row md:gap-10">
        <aside className="md:w-52 md:shrink-0">
          <Suspense fallback={<AdminNavLinks />}>
            <AdminNav />
          </Suspense>
        </aside>
        <main id={MAIN_CONTENT_ID} className="flex min-w-0 flex-1 flex-col">
          <Suspense fallback={<AdminPageSkeleton />}>
            <AdminGate>{children}</AdminGate>
          </Suspense>
        </main>
      </div>
    </>
  );
}

async function AdminGate({ children }: { children: ReactNode }) {
  await requireAdmin("/admin");
  return children;
}

function AdminPageSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden="true">
      <Skeleton className="h-9 w-48" />
      <Skeleton className="h-64 rounded-xl" />
    </div>
  );
}
