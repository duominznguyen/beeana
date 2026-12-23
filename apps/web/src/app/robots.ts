import type { MetadataRoute } from "next";
import { routing } from "@/i18n/routing";
import { SITE_URL } from "@/lib/site";

/** Khu vực riêng tư, không có gì để tìm kiếm. Các trang này cũng đặt noindex. */
const PRIVATE_PATHS = [
  "/admin",
  "/host",
  "/account",
  "/trips",
  "/wishlists",
  "/messages",
  "/notifications",
  "/book",
  "/payments",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        ...routing.locales.flatMap((locale) => PRIVATE_PATHS.map((path) => `/${locale}${path}`)),
      ],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
