"use client";

import { useId } from "react";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useRouter } from "@/i18n/navigation";

const ALL = "all";

interface ListingFilterProps {
  /** Trang đang lọc; lựa chọn nằm trên URL (`listingId`) như tab */
  pathname: "/host/reservations" | "/host/inbox";
  listings: { id: string; title: string }[];
  current: string | null;
  /** Tham số khác giữ nguyên khi đổi chỗ ở (vd tab đang chọn) */
  query: Record<string, string>;
  label: string;
  allLabel: string;
}

/** Lọc danh sách của chủ nhà theo một chỗ ở */
export function ListingFilter({ pathname, listings, current, query, label, allLabel }: ListingFilterProps) {
  const router = useRouter();
  const labelId = useId();
  const items = [
    { value: ALL, label: allLabel },
    ...listings.map((listing) => ({ value: listing.id, label: listing.title })),
  ];

  function change(value: string | null) {
    const listingId = value && value !== ALL ? value : null;
    router.push({ pathname, query: { ...query, ...(listingId && { listingId }) } });
  }

  return (
    <div className="flex flex-col gap-1.5 sm:w-72">
      <Label id={labelId}>{label}</Label>
      <Select items={items} value={current ?? ALL} onValueChange={change}>
        <SelectTrigger className="w-full" aria-labelledby={labelId}>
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
