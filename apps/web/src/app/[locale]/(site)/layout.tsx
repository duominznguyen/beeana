import { Suspense } from "react";
import { EmailVerificationBanner } from "@/components/layout/email-verification-banner";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { SavedListingsProvider } from "@/components/wishlists/saved-listings-provider";

/** Khu vực dành cho khách: header, footer, nhắc xác minh email và trạng thái thả tim dùng chung */
export default function SiteLayout({ children }: LayoutProps<"/[locale]">) {
  return (
    <>
      <SiteHeader />
      <Suspense fallback={null}>
        <EmailVerificationBanner />
      </Suspense>
      <main className="flex flex-1 flex-col">
        <SavedListingsProvider>{children}</SavedListingsProvider>
      </main>
      <SiteFooter />
    </>
  );
}
