import {
  checkoutPath,
  identityVerificationPath,
  resumeStaySchema,
  type MyIdentityVerification,
  type ResumeStay,
} from "@beeana/shared";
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
  return { title: t("identity"), robots: { index: false } };
}

type IdentityPageProps = PageProps<"/[locale]/account/identity-verification">;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Kỳ ở đang đặt dở, khi khách đi từ trang đặt phòng tới (?listingId&checkIn&checkOut&guests) */
function resumeFrom(query: Awaited<IdentityPageProps["searchParams"]>): ResumeStay | null {
  const parsed = resumeStaySchema.safeParse({
    listingId: first(query.listingId),
    checkIn: first(query.checkIn),
    checkOut: first(query.checkOut),
    guests: Number(first(query.guests)),
  });
  return parsed.success ? parsed.data : null;
}

/** Xác minh danh tính (C8). Cần để chỗ ở được hiển thị công khai và để đặt phòng. */
export default async function IdentityVerificationPage({ searchParams }: IdentityPageProps) {
  const t = await getTranslations("Identity");

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-10 sm:px-6">
      <Suspense
        fallback={
          <Link href="/account" className="flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeftIcon className="size-4" aria-hidden="true" />
            {t("backToAccount")}
          </Link>
        }
      >
        <BackLink searchParams={searchParams} />
      </Suspense>
      <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <IdentityContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

/** Về trang đặt phòng đang dở nếu khách đi từ đó tới, không thì về trang tài khoản */
async function BackLink({ searchParams }: Pick<IdentityPageProps, "searchParams">) {
  const [resume, t] = await Promise.all([searchParams.then(resumeFrom), getTranslations("Identity")]);
  return (
    <Link
      href={resume ? checkoutPath(resume) : "/account"}
      className="flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeftIcon className="size-4" aria-hidden="true" />
      {resume ? t("backToCheckout") : t("backToAccount")}
    </Link>
  );
}

async function IdentityContent({ searchParams }: Pick<IdentityPageProps, "searchParams">) {
  const resume = resumeFrom(await searchParams);
  await requireUser(identityVerificationPath(resume));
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
        description={resume ? t("verifiedGuest") : t("verified")}
        resume={resume && { stay: resume, label: t("toCheckout") }}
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
        hint={resume ? t("pendingGuest") : undefined}
        resume={resume && { stay: resume, label: t("backToCheckout") }}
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
        <IdentityWizard resumeStay={resume} />
      </div>
    </>
  );
}

interface StatusCardProps {
  icon: ReactNode;
  title: string;
  description: string;
  hint?: string;
  /** Có kỳ ở đang đặt dở: nút quay lại trang đặt thay cho nút về khu vực chủ nhà */
  resume: { stay: ResumeStay; label: string } | null;
}

async function StatusCard({ icon, title, description, hint, resume }: StatusCardProps) {
  const t = await getTranslations("Identity");
  return (
    <div className="flex flex-col items-center gap-4 rounded-2xl border px-6 py-12 text-center">
      {icon}
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="max-w-md text-muted-foreground">{description}</p>
      {hint && <p className="max-w-md text-sm text-muted-foreground">{hint}</p>}
      {resume ? (
        <Link href={checkoutPath(resume.stay)} className={buttonVariants()}>
          {resume.label}
        </Link>
      ) : (
        <Link href="/host" className={buttonVariants({ variant: "outline" })}>
          {t("toHost")}
        </Link>
      )}
    </div>
  );
}
