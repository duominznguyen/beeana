import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";
import { VerifyEmailCard } from "@/components/auth/verify-email-card";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("verifyEmail") };
}

/** Mở từ link trong email: /verify-email?token=... */
export default async function VerifyEmailPage() {
  const t = await getTranslations("Auth");

  return (
    <AuthCard title={t("verify.title")} description={t("verify.description")}>
      <Suspense fallback={<div className="h-10" aria-hidden="true" />}>
        <VerifyEmailCard />
      </Suspense>
    </AuthCard>
  );
}
