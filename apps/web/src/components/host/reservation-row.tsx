import type { ReservationListItem } from "@beeana/shared";
import { BadgeCheckIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { BookingStatusBadge } from "@/components/booking/booking-status-badge";
import { UserAvatar } from "@/components/user-avatar";
import { Link } from "@/i18n/navigation";
import { dayToDate } from "@/lib/calendar/month";

/** Một đặt phòng trong danh sách của chủ nhà: khách, chỗ ở, ngày, tiền chủ nhà nhận */
export function ReservationRow({ reservation }: { reservation: ReservationListItem }) {
  const t = useTranslations("HostReservations");
  const format = useFormatter();
  const { guest, listing } = reservation;

  return (
    <Link
      href={`/host/reservations/${reservation.id}`}
      className="flex flex-col gap-3 rounded-2xl border p-4 outline-none transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 sm:flex-row sm:items-center sm:gap-6"
    >
      <span className="flex items-center gap-3 sm:w-52 sm:shrink-0">
        <UserAvatar user={guest} className="size-10" />
        <span className="flex min-w-0 flex-col">
          <span className="flex items-center gap-1 font-medium">
            <span className="truncate">{guest.firstName}</span>
            {guest.identityVerified && (
              <BadgeCheckIcon className="size-4 shrink-0 text-primary" aria-label={t("guestVerified")} />
            )}
          </span>
          <span className="text-sm text-muted-foreground">
            {t("guestCount", { count: reservation.guestCount })}
          </span>
        </span>
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-sm font-medium">{listing.title}</span>
        <span className="text-sm text-muted-foreground">
          {format.dateTimeRange(dayToDate(reservation.checkIn), dayToDate(reservation.checkOut), {
            day: "numeric",
            month: "short",
            year: "numeric",
            timeZone: "UTC",
          })}
          {" · "}
          {t("nights", { count: reservation.nights })}
        </span>
        {reservation.status === "PENDING_HOST_APPROVAL" && reservation.expiresAt && (
          <span className="text-sm font-medium text-primary">
            {t("respondBy", {
              deadline: format.dateTime(new Date(reservation.expiresAt), {
                dateStyle: "medium",
                timeStyle: "short",
              }),
            })}
          </span>
        )}
      </span>
      <span className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
        <BookingStatusBadge status={reservation.status} />
        <span className="text-sm">
          <span className="text-muted-foreground">{t("payout")} </span>
          <span className="font-medium tabular-nums">
            {format.number(reservation.hostPayout, { style: "currency", currency: reservation.currency })}
          </span>
        </span>
      </span>
    </Link>
  );
}
