import type { AdminSettings } from "@beeana/shared";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { SettingsForms } from "@/components/admin/settings-forms";
import { Skeleton } from "@/components/ui/skeleton";
import { serverApiFetch } from "@/lib/api/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("adminSettings") };
}

/** Cấu hình hệ thống (A6) */
export default async function AdminSettingsPage() {
  const t = await getTranslations("AdminSettings");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="max-w-3xl text-muted-foreground">{t("description")}</p>
      </div>
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <Settings />
      </Suspense>
    </div>
  );
}

async function Settings() {
  const settings = await serverApiFetch<AdminSettings>("/admin/settings");
  return <SettingsForms initial={settings} />;
}
