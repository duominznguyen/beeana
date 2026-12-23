import { adminDashboardQuerySchema, type AdminDashboard } from "@beeana/shared";
import { FlagIcon, HouseIcon, IdCardIcon, type LucideIcon } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { MonthlyBarChart } from "@/components/charts/monthly-bar-chart";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { serverApiFetch } from "@/lib/api/server";
import { cn } from "@/lib/utils";

type SearchParams = PageProps<"/[locale]/admin">["searchParams"];

/** Tổng quan (A1): số user, listing, booking; doanh thu phí theo tháng; việc đang chờ admin */
export default async function AdminDashboardPage({ searchParams }: { searchParams: SearchParams }) {
  const t = await getTranslations("AdminDashboard");

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
      <Suspense fallback={<DashboardSkeleton />}>
        <Dashboard searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Dashboard({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const rawYear = Array.isArray(params.year) ? params.year[0] : params.year;
  const year = adminDashboardQuerySchema.shape.year.safeParse(rawYear).data;
  const [dashboard, t, format] = await Promise.all([
    serverApiFetch<AdminDashboard>(`/admin/dashboard${year ? `?year=${year}` : ""}`),
    getTranslations("AdminDashboard"),
    getFormatter(),
  ]);
  const { revenue } = dashboard;
  const money = (value: number) => format.number(value, { style: "currency", currency: revenue.currency });
  const count = (value: number) => format.number(value);

  return (
    <div className="flex flex-col gap-10">
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatTile
          label={t("stats.users")}
          value={count(dashboard.users.total)}
          hint={t("stats.usersHint", { count: dashboard.users.newLast30Days })}
        />
        <StatTile
          label={t("stats.listings")}
          value={count(dashboard.listings.published)}
          hint={t("stats.listingsHint", { count: dashboard.listings.pendingReview })}
        />
        <StatTile
          label={t("stats.bookings")}
          value={count(dashboard.bookings.total)}
          hint={t("stats.bookingsHint", { count: dashboard.bookings.confirmedLast30Days })}
        />
      </dl>

      <section className="flex flex-col gap-4" aria-labelledby="pending-title">
        <h2 id="pending-title" className="text-xl font-semibold">
          {t("pending.title")}
        </h2>
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <PendingCard
            icon={FlagIcon}
            label={t("pending.reports")}
            value={dashboard.pending.reports}
            href="/admin/reports"
            action={t("pending.open")}
          />
          <PendingCard
            icon={HouseIcon}
            label={t("pending.listings")}
            value={dashboard.pending.listings}
            href="/admin/listings"
            action={t("pending.open")}
          />
          <PendingCard
            icon={IdCardIcon}
            label={t("pending.identity")}
            value={dashboard.pending.identityVerifications}
            href="/admin/identity"
            action={t("pending.open")}
          />
        </ul>
      </section>

      <section className="flex flex-col gap-5" aria-labelledby="revenue-title">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex flex-col gap-1">
            <h2 id="revenue-title" className="text-xl font-semibold">
              {t("revenue.title", { year: revenue.year })}
            </h2>
            <p className="max-w-2xl text-sm text-muted-foreground">{t("revenue.description")}</p>
          </div>
          {revenue.years.length > 1 && (
            <nav aria-label={t("yearLabel")} className="flex flex-wrap gap-2">
              {revenue.years.map((option) => (
                <Link
                  key={option}
                  href={{ pathname: "/admin", query: { year: option } }}
                  aria-current={option === revenue.year ? "page" : undefined}
                  className={cn(
                    "rounded-full border px-4 py-1.5 text-sm font-medium tabular-nums transition-colors hover:bg-muted",
                    option === revenue.year &&
                      "border-foreground bg-foreground text-background hover:bg-foreground",
                  )}
                >
                  {option}
                </Link>
              ))}
            </nav>
          )}
        </div>
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <StatTile
            label={t("stats.collected", { year: revenue.year })}
            value={money(revenue.totals.collected)}
          />
          <StatTile
            label={t("stats.expected", { year: revenue.year })}
            value={money(revenue.totals.expected)}
            hint={t("stats.expectedHint")}
          />
        </dl>
        <MonthlyBarChart
          year={revenue.year}
          currency={revenue.currency}
          months={revenue.months.map((month) => ({
            month: month.month,
            settled: month.collected,
            pending: month.expected,
          }))}
          text={{
            label: t("chart.label", { year: revenue.year }),
            settled: t("chart.collected"),
            pending: t("chart.expected"),
            monthSummary: ({ month, settled, pending }) =>
              t("chart.monthSummary", { month, collected: settled, expected: pending }),
            month: t("chart.month"),
            showTable: t("chart.showTable"),
          }}
        />
      </section>
    </div>
  );
}

function StatTile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl border p-5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-2xl font-semibold tracking-tight tabular-nums">{value}</dd>
      {hint && <dd className="text-sm text-muted-foreground">{hint}</dd>}
    </div>
  );
}

interface PendingCardProps {
  icon: LucideIcon;
  label: string;
  value: number;
  href: "/admin/reports" | "/admin/listings" | "/admin/identity";
  action: string;
}

function PendingCard({ icon: Icon, label, value, href, action }: PendingCardProps) {
  return (
    <li className="flex items-center justify-between gap-4 rounded-2xl border p-5">
      <div className="flex min-w-0 items-center gap-3">
        <Icon
          className={cn("size-5 shrink-0", value > 0 ? "text-primary" : "text-muted-foreground")}
          aria-hidden="true"
        />
        <p className="flex min-w-0 flex-col">
          <span className="text-2xl font-semibold tabular-nums">{value}</span>
          <span className="text-sm text-muted-foreground">{label}</span>
        </p>
      </div>
      <Link
        href={href}
        className={buttonVariants({ variant: value > 0 ? "default" : "outline", size: "sm" })}
      >
        {action}
      </Link>
    </li>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-10" aria-hidden="true">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }, (_, index) => (
          <Skeleton key={index} className="h-28 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-24 rounded-2xl" />
      <Skeleton className="h-72 rounded-2xl" />
    </div>
  );
}
