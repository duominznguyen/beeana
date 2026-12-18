import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AuthCard, AuthFormSkeleton } from "@/components/auth/auth-card";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("resetPassword") };
}

/** Mở từ link trong email: /reset-password?token=... */
export default async function ResetPasswordPage() {
  const t = await getTranslations("Auth");

  return (
    <AuthCard title={t("reset.title")} description={t("reset.description")}>
      <Suspense fallback={<AuthFormSkeleton />}>
        <ResetPasswordForm />
      </Suspense>
    </AuthCard>
  );
}
