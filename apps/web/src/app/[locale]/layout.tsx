import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { beVietnamPro } from "@/lib/fonts";
import { MAIN_CONTENT_ID, SITE_URL, openGraphBase } from "@/lib/site";
import "../globals.css";

// Bắt buộc khi bật Cache Components: mỗi root param phải có ít nhất một giá trị
export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: LayoutProps<"/[locale]">): Promise<Metadata> {
  const [{ locale }, t] = await Promise.all([params, getTranslations("Metadata")]);
  return {
    // Link tuyệt đối trong metadata (ảnh Open Graph, canonical) dựng từ đây
    metadataBase: new URL(SITE_URL),
    title: { default: t("title"), template: t("titleTemplate") },
    description: t("description"),
    openGraph: openGraphBase(locale),
  };
}

export default async function LocaleLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }
  const t = await getTranslations("Common");

  return (
    <html lang={locale} className={`${beVietnamPro.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        {/* Người dùng bàn phím bỏ qua header và menu; mọi layout đặt id này cho thẻ <main> */}
        <a
          href={`#${MAIN_CONTENT_ID}`}
          className="sr-only z-50 rounded-lg bg-background px-4 py-2 font-medium shadow-md focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:ring-3 focus:ring-ring/50"
        >
          {t("skipToContent")}
        </a>
        {/* Header, footer riêng cho từng khu vực: (site) cho khách, host/ cho chủ nhà, admin/ cho quản trị */}
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
