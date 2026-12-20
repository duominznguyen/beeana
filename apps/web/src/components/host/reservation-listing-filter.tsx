"use client";

import type { HostReservationTab } from "@beeana/shared";
import { useTranslations } from "next-intl";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useRouter } from "@/i18n/navigation";

const ALL = "all";

interface ReservationListingFilterProps {
  listings: { id: string; title: string }[];
  current: string | null;
  tab: HostReservationTab;
}

/** Lọc đặt phòng theo chỗ ở; lựa chọn nằm trên URL như tab */
export function ReservationListingFilter({ listings, current, tab }: ReservationListingFilterProps) {
  const t = useTranslations("HostReservations");
  const router = useRouter();
  const items = [
    { value: ALL, label: t("allListings") },
    ...listings.map((listing) => ({ value: listing.id, label: listing.title })),
  ];

  function change(value: string | null) {
    const listingId = value && value !== ALL ? value : null;
    router.push({ pathname: "/host/reservations", query: { tab, ...(listingId && { listingId }) } });
  }

  return (
    <div className="flex flex-col gap-1.5 sm:w-72">
      <Label id="reservation-listing-filter">{t("listingFilter")}</Label>
      <Select items={items} value={current ?? ALL} onValueChange={change}>
        <SelectTrigger className="w-full" aria-labelledby="reservation-listing-filter">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
