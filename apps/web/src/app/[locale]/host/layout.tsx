import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { HostNav, HostNavLinks } from "@/components/host/host-nav";
import { AreaHeader } from "@/components/layout/area-header";
import { MAIN_CONTENT_ID } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata");
  return { title: { default: t("pages.host"), template: t("titleTemplate") }, robots: { index: false } };
}

/** Khu vực chủ nhà. Cùng tài khoản với khu vực khách, chỉ khác giao diện (C2). */
export default async function HostLayout({ children }: LayoutProps<"/[locale]/host">) {
  const t = await getTranslations("Host");

  return (
    <>
      <AreaHeader
        label={t("mode")}
        mode="host"
        exit={{ href: "/", label: t("switchToGuest") }}
        nav={
          <Suspense fallback={<HostNavLinks />}>
            <HostNav />
          </Suspense>
        }
      />
      <main id={MAIN_CONTENT_ID} className="flex flex-1 flex-col">
        {children}
      </main>
    </>
  );
}
