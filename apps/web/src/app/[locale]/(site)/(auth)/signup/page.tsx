import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AuthCard, AuthFormSkeleton } from "@/components/auth/auth-card";
import { GoogleSignIn } from "@/components/auth/google-sign-in";
import { SignupForm } from "@/components/auth/signup-form";
import { Link } from "@/i18n/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("signup") };
}

export default async function SignupPage() {
  const t = await getTranslations("Auth");

  return (
    <AuthCard
      title={t("signup.title")}
      description={t("signup.description")}
      footer={
        <p>
          {t("signup.hasAccount")}{" "}
          <Link href="/login" className="font-medium text-primary hover:underline">
            {t("signup.loginLink")}
          </Link>
        </p>
      }
    >
      <Suspense fallback={null}>
        <GoogleSignIn />
      </Suspense>
      <Suspense fallback={<AuthFormSkeleton />}>
        <SignupForm />
      </Suspense>
    </AuthCard>
  );
}
