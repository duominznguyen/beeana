import { reportCanHideContent, type AdminReportDetail, type ReportUserDto } from "@beeana/shared";
import { ArrowLeftIcon, ExternalLinkIcon } from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense, type ReactNode } from "react";
import { AuditHistory } from "@/components/admin/audit-history";
import { ConfirmActionDialog, ReasonActionDialog } from "@/components/admin/moderation-dialogs";
import { ListingStatusBadge } from "@/components/host/listing-status-badge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { UserAvatar } from "@/components/user-avatar";
import { Link } from "@/i18n/navigation";
import { fetchOrNotFound } from "@/lib/listings/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("adminReport") };
}

type Params = PageProps<"/[locale]/admin/reports/[id]">["params"];

export default async function AdminReportPage({ params }: { params: Params }) {
  const t = await getTranslations("AdminReports");

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/admin/reports"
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
        <ReportReview params={params} />
      </Suspense>
    </div>
  );
}

const STATUS_VARIANTS = { OPEN: "destructive", DISMISSED: "secondary", ACTIONED: "default" } as const;

async function ReportReview({ params }: { params: Params }) {
  const { id } = await params;
  const [report, t, format] = await Promise.all([
    fetchOrNotFound<AdminReportDetail>(`/admin/reports/${encodeURIComponent(id)}`),
    getTranslations(),
    getFormatter(),
  ]);
  const dateTime = (value: string) =>
    format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short" });
  const fullName = (user: { firstName: string; lastName: string }) =>
    t("Common.fullName", { firstName: user.firstName, lastName: user.lastName });
  const base = `/admin/reports/${report.id}`;
  const type = report.targetType;
  const owner = report.owner;
  const open = report.status === "OPEN";
  const canHide = reportCanHideContent(type) && targetExists(report);
  const canSuspend = owner !== null && owner.role !== "ADMIN";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={STATUS_VARIANTS[report.status]}>{t(`AdminReports.status.${report.status}`)}</Badge>
          {report.action && <Badge variant="outline">{t(`AdminReports.action.${report.action}`)}</Badge>}
          {open && report.openReportsOnTarget > 1 && (
            <Badge variant="secondary">
              {t("AdminReports.openCount", { count: report.openReportsOnTarget })}
            </Badge>
          )}
        </div>
        <h1 className="text-3xl font-semibold tracking-tight">
          {t("AdminReports.detail.title", { type: t(`AdminReports.type.${type}`).toLowerCase() })}
        </h1>
      </div>

      {open && (
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("AdminReports.detail.actions")}>
          <ConfirmActionDialog
            endpoint={`${base}/dismiss`}
            variant="outline"
            text={{
              trigger: t("AdminReports.dismiss.trigger"),
              title: t("AdminReports.dismiss.title"),
              description: t("AdminReports.dismiss.description"),
              confirm: t("AdminReports.dismiss.confirm"),
            }}
          />
          {canHide && type !== "USER" && (
            <ReasonActionDialog
              endpoint={`${base}/hide-content`}
              text={{
                trigger: t("AdminReports.hide.trigger"),
                title: t("AdminReports.hide.title"),
                description: t(`AdminReports.hide.description.${type}`),
                confirm: t("AdminReports.hide.confirm"),
                reasonHint: t(`AdminReports.hide.reasonHint.${type}`),
              }}
            />
          )}
          {canSuspend && owner.status !== "SUSPENDED" && (
            <ReasonActionDialog
              endpoint={`${base}/suspend-user`}
              text={{
                trigger: t("AdminReports.suspend.trigger"),
                title: t("AdminReports.suspend.title", { name: fullName(owner) }),
                description: t("AdminReports.suspend.description"),
                confirm: t("AdminReports.suspend.confirm"),
                reasonHint: t("Admin.actions.reasonHint"),
              }}
            />
          )}
          {owner?.role === "ADMIN" && (
            <p className="self-center text-sm text-muted-foreground">
              {t("AdminReports.detail.noSuspendAdmin")}
            </p>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>{t("AdminReports.detail.target")}</h2>
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <TargetPreview report={report} dateTime={dateTime} fullName={fullName} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                <h2>{t("AdminReports.detail.report")}</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-4 text-sm sm:grid-cols-2">
                <Fact label={t("AdminReports.detail.reason")}>{t(`Reports.reasons.${report.reason}`)}</Fact>
                <Fact label={t("AdminReports.detail.createdAt")}>{dateTime(report.createdAt)}</Fact>
                <Fact label={t("AdminReports.detail.reporter")}>
                  <UserLink user={report.reporter} name={fullName(report.reporter)} />
                </Fact>
                {report.details && (
                  <Fact label={t("AdminReports.detail.details")} wide>
                    <span className="whitespace-pre-line">{report.details}</span>
                  </Fact>
                )}
              </dl>
            </CardContent>
          </Card>

          {!open && (
            <Card>
              <CardHeader>
                <CardTitle>
                  <h2>{t("AdminReports.detail.resolution")}</h2>
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-1 text-sm">
                <p className="font-medium">
                  {report.action
                    ? t(`AdminReports.action.${report.action}`)
                    : t(`AdminReports.status.${report.status}`)}
                </p>
                {report.resolver && report.resolvedAt && (
                  <p className="text-muted-foreground">
                    {t("AdminReports.detail.resolvedBy", {
                      name: fullName(report.resolver),
                      date: dateTime(report.resolvedAt),
                    })}
                  </p>
                )}
                {report.resolutionNote && (
                  <p>{t("AdminReports.detail.note", { note: report.resolutionNote })}</p>
                )}
              </CardContent>
            </Card>
          )}

          {report.otherReports.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="text-lg font-semibold">{t("AdminReports.detail.otherReports")}</h2>
              <ul className="flex flex-col divide-y rounded-xl border">
                {report.otherReports.map((other) => (
                  <li key={other.id} className="flex flex-col gap-1 px-4 py-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link href={`/admin/reports/${other.id}`} className="font-medium hover:underline">
                        {t(`Reports.reasons.${other.reason}`)}
                      </Link>
                      <Badge variant={STATUS_VARIANTS[other.status]}>
                        {t(`AdminReports.status.${other.status}`)}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground">
                      {fullName(other.reporter)} · {dateTime(other.createdAt)}
                    </p>
                    {other.details && <p className="whitespace-pre-line">{other.details}</p>}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="flex flex-col gap-6">
          {owner && (
            <Card>
              <CardHeader>
                <CardTitle>
                  <h2>{t("AdminReports.detail.owner")}</h2>
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-2 text-sm">
                <UserLink user={owner} name={fullName(owner)} />
                <div className="flex flex-wrap gap-2">
                  {owner.status === "SUSPENDED" && (
                    <Badge variant="destructive">{t("AdminReports.detail.suspended")}</Badge>
                  )}
                  {owner.role === "ADMIN" && (
                    <Badge variant="secondary">{t("AdminReports.detail.admin")}</Badge>
                  )}
                </div>
              </CardContent>
            </Card>
          )}
          <section className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold">{t("AdminReports.detail.history")}</h2>
            <AuditHistory entries={report.history} />
          </section>
        </div>
      </div>
    </div>
  );
}

function targetExists(report: AdminReportDetail): boolean {
  const { target } = report;
  switch (target.type) {
    case "LISTING":
      return target.listing !== null;
    case "USER":
      return target.user !== null;
    case "REVIEW":
      return target.review !== null;
    case "MESSAGE":
      return target.message !== null;
  }
}

async function TargetPreview({
  report,
  dateTime,
  fullName,
}: {
  report: AdminReportDetail;
  dateTime: (value: string) => string;
  fullName: (user: { firstName: string; lastName: string }) => string;
}) {
  const t = await getTranslations("AdminReports");
  const { target } = report;
  const gone = <p className="text-sm text-muted-foreground">{t("detail.targetGone")}</p>;
  const hiddenNote = (hiddenAt: string | null) =>
    hiddenAt && (
      <Badge variant="outline" className="w-fit">
        {t("detail.hiddenAt", { date: dateTime(hiddenAt) })}
      </Badge>
    );
  const inListing = (listing: { id: string; title: string | null }) =>
    t.rich("detail.inListing", {
      title: listing.title ?? t("detail.untitled"),
      link: (chunks) => (
        <Link
          href={`/admin/listings/${listing.id}`}
          className="underline underline-offset-4 hover:text-foreground"
        >
          {chunks}
        </Link>
      ),
    });

  switch (target.type) {
    case "LISTING": {
      const { listing } = target;
      if (!listing) {
        return gone;
      }
      return (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
          {listing.coverUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- ảnh từ kho file
            <img
              src={listing.coverUrl}
              alt=""
              width={160}
              height={112}
              loading="lazy"
              decoding="async"
              className="h-28 w-40 shrink-0 rounded-lg object-cover"
            />
          )}
          <div className="flex min-w-0 flex-col gap-2">
            <p className="font-medium">{listing.title ?? t("detail.untitled")}</p>
            <ListingStatusBadge status={listing.status} />
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              <Link href={`/admin/listings/${listing.id}`} className="underline-offset-4 hover:underline">
                {t("detail.openAdminListing")}
              </Link>
              {listing.status === "PUBLISHED" && (
                <Link
                  href={`/rooms/${listing.id}`}
                  target="_blank"
                  className="flex items-center gap-1 underline-offset-4 hover:underline"
                >
                  {t("detail.openPublic")}
                  <ExternalLinkIcon className="size-3.5" aria-hidden="true" />
                </Link>
              )}
            </div>
          </div>
        </div>
      );
    }
    case "USER":
      return target.user ? <UserLink user={target.user} name={fullName(target.user)} /> : gone;
    case "REVIEW": {
      const { review } = target;
      if (!review) {
        return gone;
      }
      return (
        <div className="flex flex-col gap-2 text-sm">
          {hiddenNote(review.hiddenAt)}
          <p className="font-medium">{t("detail.rating", { rating: review.overallRating })}</p>
          <blockquote className="border-l-2 pl-4 whitespace-pre-line">{review.comment}</blockquote>
          <p className="text-muted-foreground">
            {fullName(review.author)} · {inListing(review.listing)}
          </p>
          {review.hiddenAt && (
            <RestoreButton endpoint={`/admin/reviews/${review.id}/restore`} kind="review" />
          )}
        </div>
      );
    }
    case "MESSAGE": {
      const { message } = target;
      if (!message) {
        return gone;
      }
      return (
        <div className="flex flex-col gap-2 text-sm">
          {hiddenNote(message.hiddenAt)}
          <blockquote className="border-l-2 pl-4 whitespace-pre-line [overflow-wrap:anywhere]">
            {message.body}
          </blockquote>
          <p className="text-muted-foreground">
            {message.sender ? fullName(message.sender) : t("detail.systemSender")} ·{" "}
            {t("detail.sentAt", { date: dateTime(message.createdAt) })}
          </p>
          <p className="text-muted-foreground">{inListing(message.listing)}</p>
          {message.hiddenAt && (
            <RestoreButton endpoint={`/admin/messages/${message.id}/restore`} kind="message" />
          )}
        </div>
      );
    }
  }
}

async function RestoreButton({ endpoint, kind }: { endpoint: string; kind: "review" | "message" }) {
  const t = await getTranslations("AdminReports.restore");
  return (
    <div>
      <ConfirmActionDialog
        endpoint={endpoint}
        variant="outline"
        text={{
          trigger: t("trigger"),
          title: t(kind === "review" ? "reviewTitle" : "messageTitle"),
          description: t(kind === "review" ? "reviewDescription" : "messageDescription"),
          confirm: t("confirm"),
        }}
      />
    </div>
  );
}

function UserLink({ user, name }: { user: ReportUserDto; name: string }) {
  return (
    <Link href={`/admin/users/${user.id}`} className="flex w-fit items-center gap-3 hover:underline">
      <UserAvatar user={user} />
      <span className="flex min-w-0 flex-col">
        <span className="font-medium">{name}</span>
        <span className="truncate text-muted-foreground">{user.email}</span>
      </span>
    </Link>
  );
}

function Fact({ label, children, wide = false }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "flex flex-col gap-1 sm:col-span-2" : "flex flex-col gap-1"}>
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
