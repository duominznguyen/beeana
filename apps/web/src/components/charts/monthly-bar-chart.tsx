import { useFormatter } from "next-intl";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { chartScale } from "@/lib/earnings/chart";
import { cn } from "@/lib/utils";

/** Số tiền của một tháng: phần đã chốt (cột dưới, đậm) và phần còn chờ (chồng lên trên, nhạt) */
export interface MonthlyAmounts {
  /** 1–12 */
  month: number;
  settled: number;
  pending: number;
}

export interface MonthlyBarChartText {
  /** Tên biểu đồ (đọc cho trình đọc màn hình), vd "Thu nhập theo tháng năm 2027" */
  label: string;
  settled: string;
  pending: string;
  /** Câu đọc cho một tháng, vd "Tháng một: đã nhận 1.000.000 ₫, sắp nhận 0 ₫" */
  monthSummary: (values: { month: string; settled: string; pending: string }) => string;
  month: string;
  showTable: string;
}

interface MonthlyBarChartProps {
  year: number;
  months: MonthlyAmounts[];
  currency: string;
  text: MonthlyBarChartText;
}

/**
 * Tiền theo 12 tháng: mỗi tháng một cột, phần đã chốt ở dưới, phần còn chờ chồng lên trên (cùng tông,
 * hai bậc). Rê chuột hoặc Tab tới một tháng để xem số tiền; bảng số bên dưới có đủ mọi giá trị.
 */
export function MonthlyBarChart({ year, months, currency, text }: MonthlyBarChartProps) {
  const format = useFormatter();
  const scale = chartScale(Math.max(...months.map((month) => month.settled + month.pending)));
  const money = (value: number) => format.number(value, { style: "currency", currency });
  const tick = (value: number) => format.number(value, { notation: "compact", maximumFractionDigits: 1 });
  const monthName = (month: number) =>
    format.dateTime(new Date(Date.UTC(year, month - 1, 1)), { month: "long", timeZone: "UTC" });
  const percent = (value: number) => `${(value / scale.max) * 100}%`;

  return (
    <figure className="flex flex-col gap-4">
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
        <li className="flex items-center gap-2">
          <span className="size-3 rounded-[3px] bg-chart-paid" aria-hidden="true" />
          {text.settled}
        </li>
        <li className="flex items-center gap-2">
          <span className="size-3 rounded-[3px] bg-chart-upcoming" aria-hidden="true" />
          {text.pending}
        </li>
      </ul>

      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
        {/* Trục dọc: nhãn các vạch */}
        <div
          className="relative h-52 text-right text-xs text-muted-foreground tabular-nums"
          aria-hidden="true"
        >
          {scale.ticks.map((value) => (
            <span
              key={value}
              className="absolute right-0 block translate-y-1/2 leading-none"
              style={{ bottom: percent(value) }}
            >
              {tick(value)}
            </span>
          ))}
          {/* Giữ chỗ cho nhãn dài nhất */}
          <span className="invisible block leading-none">{tick(scale.max)}</span>
        </div>

        <div className="relative h-52">
          {scale.ticks.map((value) => (
            <div
              key={value}
              className="absolute inset-x-0 border-t border-border"
              style={{ bottom: percent(value) }}
              aria-hidden="true"
            />
          ))}
          <ol className="relative grid h-full grid-cols-12 gap-x-1" aria-label={text.label}>
            {months.map((month) => {
              const total = month.settled + month.pending;
              const tooltipSide =
                month.month <= 2 ? "left-0" : month.month >= 11 ? "right-0" : "left-1/2 -translate-x-1/2";
              return (
                <li
                  key={month.month}
                  tabIndex={0}
                  aria-label={text.monthSummary({
                    month: monthName(month.month),
                    settled: money(month.settled),
                    pending: money(month.pending),
                  })}
                  className="group relative flex h-full flex-col items-center justify-end rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {total > 0 && (
                    <div
                      className="flex w-full max-w-6 flex-col gap-[2px] transition-opacity group-hover:opacity-80"
                      style={{ height: percent(total) }}
                      aria-hidden="true"
                    >
                      {month.pending > 0 && (
                        <div
                          className="min-h-0.5 rounded-t-[4px] bg-chart-upcoming"
                          style={{ flexGrow: month.pending }}
                        />
                      )}
                      {month.settled > 0 && (
                        <div
                          className={cn("min-h-0.5 bg-chart-paid", month.pending === 0 && "rounded-t-[4px]")}
                          style={{ flexGrow: month.settled }}
                        />
                      )}
                    </div>
                  )}
                  <div
                    className={cn(
                      "pointer-events-none absolute z-10 hidden w-max flex-col gap-1 rounded-lg border bg-popover px-3 py-2 text-xs whitespace-nowrap text-popover-foreground shadow-md group-hover:flex group-focus-visible:flex",
                      tooltipSide,
                    )}
                    style={{ bottom: `calc(${percent(total)} + 0.5rem)` }}
                    aria-hidden="true"
                  >
                    <span className="font-medium">{monthName(month.month)}</span>
                    <TooltipRow color="bg-chart-paid" label={text.settled} value={money(month.settled)} />
                    <TooltipRow color="bg-chart-upcoming" label={text.pending} value={money(month.pending)} />
                  </div>
                </li>
              );
            })}
          </ol>
        </div>

        <div aria-hidden="true" />
        <ol
          className="grid grid-cols-12 gap-x-1 pt-2 text-center text-xs text-muted-foreground tabular-nums"
          aria-hidden="true"
        >
          {months.map((month) => (
            <li key={month.month}>{month.month}</li>
          ))}
        </ol>
      </div>
      <figcaption className="sr-only">{text.label}</figcaption>

      <details className="group/details text-sm">
        <summary className="w-fit cursor-pointer text-muted-foreground underline-offset-4 hover:underline">
          {text.showTable}
        </summary>
        <Table className="mt-3">
          <TableHeader>
            <TableRow>
              <TableHead>{text.month}</TableHead>
              <TableHead className="text-right">{text.settled}</TableHead>
              <TableHead className="text-right">{text.pending}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {months.map((month) => (
              <TableRow key={month.month}>
                <TableCell className="capitalize">{monthName(month.month)}</TableCell>
                <TableCell className="text-right tabular-nums">{money(month.settled)}</TableCell>
                <TableCell className="text-right tabular-nums">{money(month.pending)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </details>
    </figure>
  );
}

function TooltipRow({ color, label, value }: { color: string; label: string; value: string }) {
  return (
    <span className="flex items-center justify-between gap-4">
      <span className="flex items-center gap-1.5 text-muted-foreground">
        <span className={cn("h-0.5 w-3 rounded-full", color)} />
        {label}
      </span>
      <strong className="font-semibold tabular-nums">{value}</strong>
    </span>
  );
}
