import { CheckIcon } from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense, type ReactNode } from "react";
import { AvatarUploader } from "@/components/account/avatar-uploader";
import { ProfileForm } from "@/components/account/profile-form";
import { ResendVerificationButton } from "@/components/account/resend-verification-button";
import { SignOutEverywhereButton } from "@/components/account/sign-out-everywhere-button";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { BROWSER_API_BASE } from "@/lib/api/client";
import { getAuthProviders } from "@/lib/api/providers";
import { requireUser } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("account"), robots: { index: false } };
}

export default async function AccountPage() {
  const t = await getTranslations("Account");

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
      <Suspense fallback={<AccountSkeleton />}>
        <AccountSections />
      </Suspense>
    </div>
  );
}

async function AccountSections() {
  const [user, providers, locale, t] = await Promise.all([
    requireUser("/account"),
    getAuthProviders(),
    getLocale(),
    getTranslations("Account"),
  ]);
  const connectGoogleHref = `${BROWSER_API_BASE}/auth/oidc/google/login?${new URLSearchParams({
    link: "true",
    redirectTo: `/${locale}/account`,
  })}`;

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>{t("profile.title")}</h2>
          </CardTitle>
          <CardDescription>{t("profile.description")}</CardDescription>
          <CardAction>
            <Link href={`/users/${user.id}`} className={buttonVariants({ variant: "link", className: "px-0" })}>
              {t("profile.viewPublic")}
            </Link>
          </CardAction>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <AvatarUploader user={user} />
          <Separator />
          <ProfileForm profile={user} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>{t("email.title")}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{user.email}</span>
            {user.emailVerified ? (
              <Badge variant="secondary">
                <CheckIcon data-icon="inline-start" />
                {t("email.verified")}
              </Badge>
            ) : (
              <Badge variant="destructive">{t("email.unverified")}</Badge>
            )}
          </div>
          {!user.emailVerified && (
            <>
              <p className="text-sm text-muted-foreground">{t("email.unverifiedHint")}</p>
              <ResendVerificationButton
                variant="outline"
                className="w-fit"
                label={t("email.resend")}
                sentLabel={t("email.sent")}
              />
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>{t("identity.title")}</h2>
          </CardTitle>
          <CardDescription>{t("identity.description")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          {user.identityVerified ? (
            <Badge variant="secondary">
              <CheckIcon data-icon="inline-start" />
              {t("identity.verified")}
            </Badge>
          ) : (
            <Badge variant="outline">{t("identity.unverified")}</Badge>
          )}
          <Link
            href="/account/identity-verification"
            className={buttonVariants({ variant: user.identityVerified ? "ghost" : "outline" })}
          >
            {user.identityVerified ? t("identity.view") : t("identity.start")}
          </Link>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>{t("security.title")}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          {(providers.google || user.googleLinked) && (
            <SecurityRow
              title={t("security.google")}
              status={user.googleLinked ? t("security.googleLinked") : t("security.googleNotLinked")}
            >
              {!user.googleLinked && (
                <a href={connectGoogleHref} className={buttonVariants({ variant: "outline" })}>
                  {t("security.googleConnect")}
                </a>
              )}
            </SecurityRow>
          )}
          <SecurityRow
            title={t("security.password")}
            status={user.hasPassword ? t("security.passwordSet") : t("security.passwordNotSet")}
            hint={t("security.passwordViaEmail")}
          >
            <Link href="/forgot-password" className={buttonVariants({ variant: "outline" })}>
              {user.hasPassword ? t("security.passwordChange") : t("security.passwordCreate")}
            </Link>
          </SecurityRow>
          <Separator />
          <SecurityRow title={t("security.signOutEverywhere")} hint={t("security.signOutEverywhereHint")}>
            <SignOutEverywhereButton />
          </SecurityRow>
        </CardContent>
      </Card>
    </>
  );
}

function SecurityRow({
  title,
  status,
  hint,
  children,
}: {
  title: string;
  status?: string;
  hint?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-0.5">
        <h3 className="font-medium">{title}</h3>
        {status && <p className="text-sm">{status}</p>}
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

function AccountSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <Skeleton className="h-96 rounded-xl" />
      <Skeleton className="h-32 rounded-xl" />
      <Skeleton className="h-56 rounded-xl" />
    </div>
  );
}
