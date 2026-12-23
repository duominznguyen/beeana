import { Suspense } from "react";
import { EmailVerificationBanner } from "@/components/layout/email-verification-banner";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { SavedListingsProvider } from "@/components/wishlists/saved-listings-provider";
import { MAIN_CONTENT_ID } from "@/lib/site";

/** Khu vực dành cho khách: header, footer, nhắc xác minh email và trạng thái thả tim dùng chung */
export default function SiteLayout({ children }: LayoutProps<"/[locale]">) {
  return (
    <>
      <SiteHeader />
      <Suspense fallback={null}>
        <EmailVerificationBanner />
      </Suspense>
      <main id={MAIN_CONTENT_ID} className="flex flex-1 flex-col">
        <SavedListingsProvider>{children}</SavedListingsProvider>
      </main>
      <SiteFooter />
    </>
  );
}
