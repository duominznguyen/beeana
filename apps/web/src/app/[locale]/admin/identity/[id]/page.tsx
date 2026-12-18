import type { AdminIdentityDetail } from "@beeana/shared";
import { ArrowLeftIcon, EyeIcon } from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense, type ReactNode } from "react";
import { ConfirmActionDialog, ReasonActionDialog } from "@/components/admin/moderation-dialogs";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { UserAvatar } from "@/components/user-avatar";
import { Link } from "@/i18n/navigation";
import { fetchOrNotFound } from "@/lib/listings/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("adminIdentity") };
}

type Params = PageProps<"/[locale]/admin/identity/[id]">["params"];

export default async function AdminIdentityDetailPage({ params }: { params: Params }) {
  const t = await getTranslations("Admin.identity");

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/admin/identity"
        className="flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" aria-hidden="true" />
        {t("back")}
      </Link>
      <Suspense
        fallback={
          <div className="flex flex-col gap-6" aria-hidden="true">
            <Skeleton className="h-9 w-72" />
            <Skeleton className="h-80 rounded-xl" />
          </div>
        }
      >
        <IdentityReview params={params} />
      </Suspense>
    </div>
  );
}

const STATUS_VARIANTS = { PENDING: "secondary", VERIFIED: "default", REJECTED: "destructive" } as const;

async function IdentityReview({ params }: { params: Params }) {
  const { id } = await params;
  // Mỗi lần tải trang là một lần xem ảnh giấy tờ: API ghi log trước khi cấp URL
  const [detail, t, format] = await Promise.all([
    fetchOrNotFound<AdminIdentityDetail>(`/admin/identity-verifications/${encodeURIComponent(id)}`),
    getTranslations(),
    getFormatter(),
  ]);
  const name = t("Common.fullName", { firstName: detail.user.firstName, lastName: detail.user.lastName });
  const dateTime = (value: string) => format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short" });
  const base = `/admin/identity-verifications/${detail.id}`;
  const images: { key: string; label: string; url: string }[] = [
    { key: "front", label: t("Admin.identity.front"), url: detail.images.front },
    ...(detail.images.back ? [{ key: "back", label: t("Admin.identity.backSide"), url: detail.images.back }] : []),
    { key: "selfie", label: t("Admin.identity.selfie"), url: detail.images.selfie },
  ];

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <UserAvatar user={detail.user} className="size-14 text-lg" />
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold">{name}</h1>
            <p className="text-muted-foreground">{detail.user.email}</p>
            <Badge variant={STATUS_VARIANTS[detail.status]}>{t(`Admin.identity.status.${detail.status}`)}</Badge>
          </div>
        </div>
        {detail.status === "PENDING" && (
          <div className="flex flex-wrap gap-2">
            <ConfirmActionDialog
              endpoint={`${base}/approve`}
              redirectTo="/admin/identity"
              text={{
                trigger: t("Admin.identity.approve"),
                title: t("Admin.identity.approveTitle", { name }),
                description: t("Admin.identity.approveDescription"),
                confirm: t("Admin.identity.approveConfirm"),
              }}
            />
            <ReasonActionDialog
              endpoint={`${base}/reject`}
              redirectTo="/admin/identity"
              text={{
                trigger: t("Admin.identity.reject"),
                title: t("Admin.identity.rejectTitle", { name }),
                description: t("Admin.identity.rejectDescription"),
                confirm: t("Admin.identity.rejectConfirm"),
              }}
            />
          </div>
        )}
      </div>

      <p className="flex items-start gap-2 rounded-lg bg-muted px-4 py-3 text-sm">
        <EyeIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        {t("Admin.identity.viewLogged", { time: format.dateTime(new Date(detail.imagesExpireAt), { timeStyle: "short" }) })}
      </p>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {images.map((image) => (
          <figure key={image.key} className="flex flex-col gap-2">
            <a href={image.url} target="_blank" rel="noreferrer" className="overflow-hidden rounded-xl border bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element -- URL ký tạm thời từ kho riêng tư */}
              <img src={image.url} alt={image.label} className="aspect-4/3 size-full object-contain" />
            </a>
            <figcaption className="text-sm text-muted-foreground">{image.label}</figcaption>
          </figure>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>{t("Admin.identity.declared")}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
              <Info label={t("Admin.identity.document")}>{t(`Identity.documentType.${detail.documentType}`)}</Info>
              <Info label={t("Identity.details.legalFullName")}>{detail.legalFullName}</Info>
              <Info label={t("Identity.details.dateOfBirth")}>
                {format.dateTime(new Date(`${detail.dateOfBirth}T00:00:00Z`), { dateStyle: "long", timeZone: "UTC" })}
              </Info>
              <Info label={t("Admin.identity.submitted")}>{dateTime(detail.submittedAt)}</Info>
              {detail.reviewedAt && (
                <Info label={t("Admin.identity.reviewed")}>
                  {dateTime(detail.reviewedAt)}
                  {detail.reviewer &&
                    ` · ${t("Common.fullName", { firstName: detail.reviewer.firstName, lastName: detail.reviewer.lastName })}`}
                </Info>
              )}
              {detail.rejectionReason && (
                <Info label={t("Admin.identity.rejectionReason")} wide>
                  {detail.rejectionReason}
                </Info>
              )}
            </dl>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>{t("Admin.identity.otherSubmissions")}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {detail.otherSubmissions.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("Admin.identity.noOtherSubmissions")}</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {detail.otherSubmissions.map((other) => (
                  <li key={other.id} className="flex flex-col gap-0.5 border-l-2 pl-4">
                    <Link href={`/admin/identity/${other.id}`} className="font-medium hover:underline">
                      {t(`Admin.identity.status.${other.status}`)} · {dateTime(other.submittedAt)}
                    </Link>
                    {other.rejectionReason && <span className="text-sm">{other.rejectionReason}</span>}
                  </li>
                ))}
              </ul>
            )}
            <Link href={`/admin/users/${detail.user.id}`} className="mt-4 inline-block text-sm text-primary hover:underline">
              {t("Admin.identity.viewUser")}
            </Link>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function Info({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}
