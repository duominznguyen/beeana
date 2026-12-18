import { Suspense } from "react";
import { EmailVerificationBanner } from "@/components/layout/email-verification-banner";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";

/** Khu vực dành cho khách: header, footer và nhắc xác minh email */
export default function SiteLayout({ children }: LayoutProps<"/[locale]">) {
  return (
    <>
      <SiteHeader />
      <Suspense fallback={null}>
        <EmailVerificationBanner />
      </Suspense>
      <main className="flex flex-1 flex-col">{children}</main>
      <SiteFooter />
    </>
  );
}
