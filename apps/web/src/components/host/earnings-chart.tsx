import type { EarningsMonth } from "@beeana/shared";
import { useTranslations } from "next-intl";
import { MonthlyBarChart } from "@/components/charts/monthly-bar-chart";

interface EarningsChartProps {
  year: number;
  months: EarningsMonth[];
  currency: string;
}

/** Thu nhập theo tháng của host: đã nhận ở dưới, sắp nhận chồng lên trên */
export function EarningsChart({ year, months, currency }: EarningsChartProps) {
  const t = useTranslations("HostEarnings.chart");
  return (
    <MonthlyBarChart
      year={year}
      currency={currency}
      months={months.map((month) => ({ month: month.month, settled: month.paid, pending: month.upcoming }))}
      text={{
        label: t("label", { year }),
        settled: t("paid"),
        pending: t("upcoming"),
        monthSummary: ({ month, settled, pending }) =>
          t("monthSummary", { month, paid: settled, upcoming: pending }),
        month: t("month"),
        showTable: t("showTable"),
      }}
    />
  );
}
