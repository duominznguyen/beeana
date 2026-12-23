import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

interface StatusTabsProps {
  pathname:
    | "/admin/listings"
    | "/admin/identity"
    | "/admin/bookings"
    | "/trips"
    | "/host"
    | "/host/reservations"
    | "/host/inbox";
  current: string;
  items: { value: string; label: string }[];
  /** Tên tham số trên URL chứa tab đang chọn */
  param?: string;
  /** Tham số khác giữ nguyên khi đổi tab (vd từ khóa tìm kiếm) */
  query?: Record<string, string>;
  label: string;
}

/** Lọc theo trạng thái bằng các link, nên chia sẻ được và giữ khi tải lại trang */
export function StatusTabs({ pathname, current, items, param = "status", query = {}, label }: StatusTabsProps) {
  return (
    <nav aria-label={label} className="flex gap-1 overflow-x-auto shadow-[inset_0_-1px_0_var(--color-border)]">
      {items.map((item) => {
        const active = item.value === current;
        return (
          <Link
            key={item.value}
            href={{ pathname, query: { ...query, [param]: item.value } }}
            aria-current={active ? "page" : undefined}
            className={cn(
              "border-b-2 border-transparent px-3 py-2 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground",
              active && "border-foreground text-foreground",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
