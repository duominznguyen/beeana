import type { AdminAmenityGroup } from "@beeana/shared";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AmenityManager } from "@/components/admin/amenity-manager";
import { Skeleton } from "@/components/ui/skeleton";
import { serverApiFetch } from "@/lib/api/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("adminAmenities") };
}

/** Quản lý tiện nghi (A4) */
export default async function AdminAmenitiesPage() {
  const t = await getTranslations("AdminAmenities");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="max-w-3xl text-muted-foreground">{t("description")}</p>
      </div>
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <Amenities />
      </Suspense>
    </div>
  );
}

async function Amenities() {
  const groups = await serverApiFetch<AdminAmenityGroup[]>("/admin/amenities");
  return <AmenityManager initial={groups} />;
}
