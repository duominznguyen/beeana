"use client";

import type { Paginated, PayoutDto } from "@beeana/shared";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { FormError } from "@/components/forms/form-error";
import { SubmitButton } from "@/components/forms/submit-button";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import { apiFetch } from "@/lib/api/client";
import { formatStayRange } from "@/lib/format/stay-range";

/** Các khoản đã chi và đang giữ, mới nhất trước; "Xem thêm" tải tiếp */
export function PayoutHistory({ initial }: { initial: Paginated<PayoutDto> }) {
  const t = useTranslations("HostEarnings.history");
  const format = useFormatter();
  const [source, setSource] = useState(initial);
  const [items, setItems] = useState(initial.items);
  const [cursor, setCursor] = useState(initial.nextCursor);
  // Trang tải lại (vd vừa thêm tài khoản và các khoản được chi): bắt đầu lại từ trang đầu mới
  if (source !== initial) {
    setSource(initial);
    setItems(initial.items);
    setCursor(initial.nextCursor);
  }
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function loadMore() {
    if (!cursor) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const page = await apiFetch<Paginated<PayoutDto>>(`/host/payouts?cursor=${encodeURIComponent(cursor)}`);
      setItems((current) => [
        ...current,
        ...page.items.filter((item) => !current.some((c) => c.id === item.id)),
      ]);
      setCursor(page.nextCursor);
    } catch (caught) {
      setError(caught);
    } finally {
      setLoading(false);
    }
  }

  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("empty")}</p>;
  }
  const when = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "medium" });

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col divide-y rounded-xl border">
        {items.map((payout) => (
          <li
            key={payout.id}
            className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6"
          >
            <div className="flex min-w-0 flex-col gap-0.5">
              <Link
                href={`/host/reservations/${payout.booking.id}`}
                className="truncate font-medium underline-offset-4 hover:underline"
              >
                {payout.listing.title}
              </Link>
              <span className="text-sm text-muted-foreground">
                {t("stay", {
                  guest: payout.guestName,
                  dates: formatStayRange(format, payout.booking.checkIn, payout.booking.checkOut),
                  code: payout.booking.code,
                })}
              </span>
            </div>
            <div className="flex flex-col gap-1 sm:items-end sm:text-right">
              <span className="font-semibold tabular-nums">
                {format.number(payout.amount, { style: "currency", currency: payout.currency })}
              </span>
              {payout.status === "PAID" && payout.paidAt ? (
                <span className="text-sm text-muted-foreground">
                  {payout.method
                    ? t("paidTo", {
                        date: when(payout.paidAt),
                        bank: payout.method.bankName,
                        last4: payout.method.accountLast4,
                      })
                    : t("paid", { date: when(payout.paidAt) })}
                </span>
              ) : (
                <Badge variant="outline">{payout.status === "SCHEDULED" ? t("held") : t("cancelled")}</Badge>
              )}
            </div>
          </li>
        ))}
      </ul>
      <FormError error={error} />
      {cursor && (
        <div>
          <SubmitButton type="button" variant="outline" pending={loading} onClick={loadMore}>
            {t("more")}
          </SubmitButton>
        </div>
      )}
    </div>
  );
}
