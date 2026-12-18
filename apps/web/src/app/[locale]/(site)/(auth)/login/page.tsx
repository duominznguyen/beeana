import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AuthCard, AuthFormSkeleton } from "@/components/auth/auth-card";
import { GoogleSignIn } from "@/components/auth/google-sign-in";
import { LoginForm } from "@/components/auth/login-form";
import { Link } from "@/i18n/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("login") };
}

export default async function LoginPage() {
  const t = await getTranslations("Auth");

  return (
    <AuthCard
      title={t("login.title")}
      description={t("login.description")}
      footer={
        <p>
          {t("login.noAccount")}{" "}
          <Link href="/signup" className="font-medium text-primary hover:underline">
            {t("login.signupLink")}
          </Link>
        </p>
      }
    >
      <Suspense fallback={null}>
        <GoogleSignIn />
      </Suspense>
      <Suspense fallback={<AuthFormSkeleton />}>
        <LoginForm />
      </Suspense>
    </AuthCard>
  );
}
