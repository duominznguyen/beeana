"use client";

import { useFormatter } from "next-intl";

/** Định dạng tiền: đầy đủ ("1.200.000 ₫") hoặc rút gọn cho marker bản đồ ("1,2 Tr ₫") */
export function usePriceFormat() {
  const format = useFormatter();
  return {
    price: (value: number, currency: string) => format.number(value, { style: "currency", currency }),
    compactPrice: (value: number, currency: string) =>
      format.number(value, { style: "currency", currency, notation: "compact", maximumFractionDigits: 1 }),
  };
}
