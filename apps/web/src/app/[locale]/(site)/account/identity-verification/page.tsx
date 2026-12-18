import type { MyIdentityVerification } from "@beeana/shared";
import { ArrowLeftIcon, BadgeCheckIcon, CircleAlertIcon, HourglassIcon } from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense, type ReactNode } from "react";
import { IdentityWizard } from "@/components/identity/identity-wizard";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { serverApiFetch } from "@/lib/api/server";
import { requireUser } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("identity") };
}

/** Xác minh danh tính (C8). Cần để chỗ ở được hiển thị công khai. */
export default async function IdentityVerificationPage() {
  const t = await getTranslations("Identity");

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-10 sm:px-6">
      <Link href="/account" className="flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" aria-hidden="true" />
        {t("backToAccount")}
      </Link>
      <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <IdentityContent />
      </Suspense>
    </div>
  );
}

async function IdentityContent() {
  await requireUser("/account/identity-verification");
  const [status, t, format] = await Promise.all([
    serverApiFetch<MyIdentityVerification>("/me/identity-verification"),
    getTranslations("Identity"),
    getFormatter(),
  ]);

  if (status.verified) {
    return (
      <StatusCard
        icon={<BadgeCheckIcon className="size-12 text-primary" aria-hidden="true" />}
        title={t("verifiedTitle")}
        description={t("verified")}
      />
    );
  }

  if (status.status === "PENDING") {
    return (
      <StatusCard
        icon={<HourglassIcon className="size-12 text-muted-foreground" aria-hidden="true" />}
        title={t("pendingTitle")}
        description={t("pending", {
          date: format.dateTime(new Date(status.submittedAt!), { dateStyle: "medium", timeStyle: "short" }),
        })}
      />
    );
  }

  return (
    <>
      {status.status === "REJECTED" && (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>{t("rejectedTitle")}</AlertTitle>
          <AlertDescription>
            {status.rejectionReason ? t("rejected", { reason: status.rejectionReason }) : t("rejectedNoReason")}
          </AlertDescription>
        </Alert>
      )}
      <div className="rounded-2xl border p-6">
        <IdentityWizard />
      </div>
    </>
  );
}

async function StatusCard({ icon, title, description }: { icon: ReactNode; title: string; description: string }) {
  const t = await getTranslations("Identity");
  return (
    <div className="flex flex-col items-center gap-4 rounded-2xl border px-6 py-12 text-center">
      {icon}
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="max-w-md text-muted-foreground">{description}</p>
      <Link href="/host" className={buttonVariants({ variant: "outline" })}>
        {t("toHost")}
      </Link>
    </div>
  );
}
