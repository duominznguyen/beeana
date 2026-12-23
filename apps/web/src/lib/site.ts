import type { Metadata } from "next";
import type { routing } from "@/i18n/routing";

/**
 * URL công khai của web, không có "/" cuối: link tuyệt đối trong metadata (Open Graph), sitemap và
 * robots.txt. Được đọc cả lúc build (phần dựng sẵn) lẫn lúc chạy, nên đặt cùng một giá trị ở cả hai.
 */
export const SITE_URL = (process.env.SITE_URL ?? "http://localhost:3100").replace(/\/+$/, "");

export const SITE_NAME = "Beeana";

/** id của thẻ <main> ở mọi layout, đích của link "Bỏ qua tới nội dung chính" */
export const MAIN_CONTENT_ID = "main-content";

const OPEN_GRAPH_LOCALES = { vi: "vi_VN" } satisfies Record<(typeof routing.locales)[number], string>;

/**
 * Phần Open Graph chung. Trang nào đặt `openGraph` riêng phải trải lại phần này: Next thay cả object
 * `openGraph` của layout cha chứ không gộp từng trường.
 */
export function openGraphBase(locale: string): NonNullable<Metadata["openGraph"]> {
  return {
    siteName: SITE_NAME,
    type: "website",
    locale: OPEN_GRAPH_LOCALES[locale as keyof typeof OPEN_GRAPH_LOCALES] ?? OPEN_GRAPH_LOCALES.vi,
  };
}
