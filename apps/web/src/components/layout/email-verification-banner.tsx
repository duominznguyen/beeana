import { MailWarningIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { ResendVerificationButton } from "@/components/account/resend-verification-button";
import { getCurrentUserOrNull } from "@/lib/auth/session";

/** Nhắc người đã đăng nhập nhưng chưa xác minh email. Đọc phiên nên phải đặt trong <Suspense>. */
export async function EmailVerificationBanner() {
  const user = await getCurrentUserOrNull();
  if (!user || user.emailVerified) {
    return null;
  }

  const t = await getTranslations("EmailBanner");
  return (
    <div className="border-b bg-accent text-accent-foreground">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 text-sm sm:px-6">
        <p className="flex items-center gap-2">
          <MailWarningIcon className="size-4 shrink-0" aria-hidden="true" />
          {t("message", { email: user.email })}
        </p>
        <ResendVerificationButton
          variant="link"
          size="sm"
          className="h-auto px-0 text-accent-foreground underline"
          label={t("resend")}
          sentLabel={t("sent")}
        />
      </div>
    </div>
  );
}
