import { FlaskConicalIcon } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Logo } from "@/components/layout/logo";
import { Badge } from "@/components/ui/badge";
import { MAIN_CONTENT_ID } from "@/lib/site";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Khu vực cổng thanh toán: tách khỏi giao diện Beeana như một cổng thật, không có menu để khách
 * tập trung vào bước thanh toán. Ghi rõ đây là cổng giả lập.
 */
export default async function PaymentsLayout({ children }: LayoutProps<"/[locale]/payments">) {
  const t = await getTranslations("MockGateway");

  return (
    <>
      <header className="border-b bg-background">
        <div className="mx-auto flex h-16 w-full max-w-3xl items-center justify-between gap-4 px-4 sm:px-6">
          <Logo />
          <Badge variant="secondary">
            <FlaskConicalIcon data-icon="inline-start" />
            {t("badge")}
          </Badge>
        </div>
      </header>
      <main id={MAIN_CONTENT_ID} className="flex flex-1 flex-col bg-muted/40">
        {children}
      </main>
    </>
  );
}
