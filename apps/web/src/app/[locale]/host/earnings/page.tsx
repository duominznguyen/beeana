import {
  earningsQuerySchema,
  type HostEarnings,
  type Paginated,
  type PayoutDto,
  type PayoutMethodDto,
} from "@beeana/shared";
import { CircleAlertIcon } from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense, type ReactNode } from "react";
import { EarningsChart } from "@/components/host/earnings-chart";
import { PayoutHistory } from "@/components/host/payout-history";
import { PayoutMethods } from "@/components/host/payout-methods";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { serverApiFetch } from "@/lib/api/server";
import { requireUser } from "@/lib/auth/session";
import { formatStayRange } from "@/lib/format/stay-range";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("hostEarnings") };
}

type SearchParams = PageProps<"/[locale]/host/earnings">["searchParams"];

/** Thu nhập của chủ nhà (H7): tổng theo năm, theo tháng, theo chỗ ở, khoản sắp nhận, lịch sử chi, tài khoản */
export default async function HostEarningsPage({ searchParams }: { searchParams: SearchParams }) {
  const t = await getTranslations("HostEarnings");

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
      <Suspense fallback={<EarningsSkeleton />}>
        <Earnings searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Earnings({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const raw = Array.isArray(params.year) ? params.year[0] : params.year;
  const year = earningsQuerySchema.shape.year.safeParse(raw || undefined).data;
  const query = year ? `?year=${year}` : "";
  await requireUser(`/host/earnings${query}`);
  const [earnings, history, methods, t, format] = await Promise.all([
    serverApiFetch<HostEarnings>(`/host/earnings${query}`),
    serverApiFetch<Paginated<PayoutDto>>("/host/payouts"),
    serverApiFetch<PayoutMethodDto[]>("/host/payout-methods"),
    getTranslations("HostEarnings"),
    getFormatter(),
  ]);
  const money = (value: number) => format.number(value, { style: "currency", currency: earnings.currency });
  const { totals } = earnings;

  return (
    <div className="flex flex-col gap-8">
      {earnings.years.length > 1 && (
        <nav aria-label={t("yearLabel")} className="flex flex-wrap gap-2">
          {earnings.years.map((option) => (
            <Link
              key={option}
              href={{ pathname: "/host/earnings", query: { year: option } }}
              aria-current={option === earnings.year ? "page" : undefined}
              className={cn(
                "rounded-full border px-4 py-1.5 text-sm font-medium tabular-nums transition-colors hover:bg-muted",
                option === earnings.year &&
                  "border-foreground bg-foreground text-background hover:bg-foreground",
              )}
            >
              {option}
            </Link>
          ))}
        </nav>
      )}

      {!earnings.hasPayoutMethod && totals.upcoming > 0 && (
        <Alert>
          <CircleAlertIcon />
          <AlertTitle>{totals.held > 0 ? t("heldTitle") : t("noMethodTitle")}</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-2">
            <p>{totals.held > 0 ? t("held", { amount: money(totals.held) }) : t("noMethod")}</p>
            <a href="#payout-methods" className={buttonVariants({ size: "sm" })}>
              {t("addMethod")}
            </a>
          </AlertDescription>
        </Alert>
      )}

      <dl className="grid gap-4 sm:grid-cols-3">
        <StatTile label={t("totals.paid", { year: earnings.year })} value={money(totals.paid)} />
        <StatTile label={t("totals.upcoming")} value={money(totals.upcoming)} />
        <StatTile
          label={t("totals.held")}
          value={money(totals.held)}
          hint={totals.held > 0 ? t("totals.heldHint") : undefined}
        />
      </dl>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-12">
        <div className="flex min-w-0 flex-col gap-10">
          <Section title={t("byMonth", { year: earnings.year })}>
            <EarningsChart year={earnings.year} months={earnings.months} currency={earnings.currency} />
          </Section>

          <Section title={t("byListing.title", { year: earnings.year })}>
            {earnings.byListing.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("byListing.empty")}</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("byListing.listing")}</TableHead>
                    <TableHead className="text-right">{t("byListing.stays")}</TableHead>
                    <TableHead className="text-right">{t("byListing.paid")}</TableHead>
                    <TableHead className="text-right">{t("byListing.upcoming")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {earnings.byListing.map((row) => (
                    <TableRow key={row.listing.id}>
                      <TableCell className="max-w-56 truncate font-medium">{row.listing.title}</TableCell>
                      <TableCell className="text-right tabular-nums">{row.stays}</TableCell>
                      <TableCell className="text-right tabular-nums">{money(row.paid)}</TableCell>
                      <TableCell className="text-right tabular-nums">{money(row.upcoming)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Section>

          <Section title={t("history.title")}>
            <PayoutHistory initial={history} />
          </Section>
        </div>

        <aside className="flex flex-col gap-10">
          <Section title={t("upcoming.title")}>
            {earnings.upcoming.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("upcoming.empty")}</p>
            ) : (
              <ul className="flex flex-col divide-y rounded-xl border">
                {earnings.upcoming.map((item) => (
                  <li key={item.bookingId} className="flex flex-col gap-1 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <Link
                        href={`/host/reservations/${item.bookingId}`}
                        className="min-w-0 truncate font-medium underline-offset-4 hover:underline"
                      >
                        {item.listing.title}
                      </Link>
                      <span className="shrink-0 font-semibold tabular-nums">{money(item.amount)}</span>
                    </div>
                    <span className="text-sm text-muted-foreground">
                      {item.guestName} · {formatStayRange(format, item.checkIn, item.checkOut)}
                    </span>
                    {item.held ? (
                      <Badge variant="outline" className="w-fit">
                        {t("upcoming.held")}
                      </Badge>
                    ) : (
                      <span className="text-sm text-muted-foreground">
                        {t("upcoming.expected", {
                          date: format.dateTime(new Date(item.expectedAt), {
                            dateStyle: "medium",
                            timeStyle: "short",
                          }),
                        })}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <section id="payout-methods" className="flex scroll-mt-24 flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h2 className="text-xl font-semibold">{t("methods.title")}</h2>
              <p className="text-sm text-muted-foreground">{t("methods.hint")}</p>
            </div>
            <PayoutMethods methods={methods} />
          </section>
        </aside>
      </div>
    </div>
  );
}

function StatTile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl border p-5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-2xl font-semibold tracking-tight">{value}</dd>
      {hint && <dd className="text-sm text-muted-foreground">{hint}</dd>}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function EarningsSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-hidden="true">
      <div className="grid gap-4 sm:grid-cols-3">
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
      </div>
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-12">
        <Skeleton className="h-80 rounded-2xl" />
        <Skeleton className="h-80 rounded-2xl" />
      </div>
    </div>
  );
}
