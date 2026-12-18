import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { getAuthProviders } from "@/lib/api/providers";
import { GoogleButton } from "./google-button";

/**
 * Nút "Tiếp tục với Google", chỉ hiện khi API đã cấu hình Google.
 * Hỏi API lúc có request (không lúc build), nên phải đặt trong <Suspense>.
 */
export async function GoogleSignIn() {
  await connection();
  const providers = await getAuthProviders();
  if (!providers.google) {
    return null;
  }

  const t = await getTranslations("Auth");
  return (
    <>
      <GoogleButton label={t("continueWithGoogle")} />
      <div className="flex items-center gap-3 text-xs text-muted-foreground uppercase">
        <span className="h-px flex-1 bg-border" />
        {t("or")}
        <span className="h-px flex-1 bg-border" />
      </div>
    </>
  );
}
