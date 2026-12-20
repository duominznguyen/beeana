"use client";

import type { NightlyRate, StayDiscount } from "@beeana/shared";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Separator } from "@/components/ui/separator";
import { usePriceFormat } from "@/lib/format/use-price";
import { cn } from "@/lib/utils";

/** Các đêm cùng giá liền nhau gộp thành một dòng: "1.200.000 ₫ × 5 đêm" */
function groupRates(rates: NightlyRate[]) {
  const groups: { price: number; nights: number }[] = [];
  for (const rate of rates) {
    const last = groups.at(-1);
    if (last && last.price === rate.price) {
      last.nights++;
    } else {
      groups.push({ price: rate.price, nights: 1 });
    }
  }
  return groups;
}

interface PriceBreakdownProps {
  currency: string;
  nightlyRates: NightlyRate[];
  discount: StayDiscount | null;
  total: number;
  /** Các dòng sau tổng tiền, vd đã hoàn, phí chủ nhà, chủ nhà nhận (dùng PriceRow) */
  children?: ReactNode;
}

/** Bảng giá của một kỳ ở: giá từng đêm, giảm giá, tổng. Dùng ở khung đặt phòng, trang đặt, chuyến đi, host, admin. */
export function PriceBreakdown({ currency, nightlyRates, discount, total, children }: PriceBreakdownProps) {
  const t = useTranslations("BookingPanel");
  const { price } = usePriceFormat();

  return (
    <dl className="flex flex-col gap-2 text-sm">
      {groupRates(nightlyRates).map((group, index) => (
        <PriceRow
          key={index}
          label={t("nightsLine", { price: price(group.price, currency), count: group.nights })}
          value={price(group.price * group.nights, currency)}
        />
      ))}
      {discount && (
        <PriceRow
          className="text-emerald-700 dark:text-emerald-400"
          label={t(`discount.${discount.type}`, { percent: discount.percent })}
          value={`−${price(discount.amount, currency)}`}
        />
      )}
      <Separator className="my-2" />
      <PriceRow
        className="text-base font-semibold"
        label={t("total", { nights: nightlyRates.length })}
        value={price(total, currency)}
      />
      {children}
    </dl>
  );
}

/** Một dòng trong PriceBreakdown */
export function PriceRow({
  label,
  value,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex justify-between gap-4", className)}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
