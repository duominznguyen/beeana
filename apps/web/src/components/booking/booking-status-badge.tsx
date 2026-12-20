import type { BookingStatus } from "@beeana/shared";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const VARIANTS: Record<BookingStatus, "default" | "secondary" | "destructive" | "outline"> = {
  AWAITING_PAYMENT: "outline",
  PENDING_HOST_APPROVAL: "secondary",
  CONFIRMED: "default",
  COMPLETED: "secondary",
  DECLINED: "outline",
  EXPIRED: "outline",
  CANCELLED_BY_GUEST: "outline",
  CANCELLED_BY_HOST: "destructive",
};

/** Trạng thái đặt phòng, dùng chung cho khách, chủ nhà và admin */
export function BookingStatusBadge({ status, className }: { status: BookingStatus; className?: string }) {
  const t = useTranslations("Booking.status");
  return (
    <Badge variant={VARIANTS[status]} className={cn(className)}>
      {t(status)}
    </Badge>
  );
}
