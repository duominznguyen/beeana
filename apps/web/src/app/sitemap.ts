import type { SitemapListing } from "@beeana/shared";
import type { MetadataRoute } from "next";
import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { routing } from "@/i18n/routing";
import { publicApiFetch } from "@/lib/api/server";
import { SITE_URL } from "@/lib/site";

/**
 * Trang chủ, trang tìm kiếm và mọi chỗ ở đang hiển thị. Dựng theo từng request vì lúc build (Docker)
 * không gọi được API. API lỗi thì vẫn trả các trang cố định.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  let listings: SitemapListing[] = [];
  try {
    listings = await publicApiFetch<SitemapListing[]>("/listings/sitemap");
  } catch (error) {
    unstable_rethrow(error);
    console.error("Could not load listings for the sitemap", error);
  }

  return routing.locales.flatMap((locale) => [
    { url: `${SITE_URL}/${locale}`, changeFrequency: "daily" },
    { url: `${SITE_URL}/${locale}/search`, changeFrequency: "daily" },
    ...listings.map((listing) => ({
      url: `${SITE_URL}/${locale}/rooms/${listing.id}`,
      lastModified: listing.updatedAt,
      changeFrequency: "weekly" as const,
    })),
  ]);
}
