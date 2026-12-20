import {
  BOOKING_STATUSES,
  adminBookingsQuerySchema,
  type AdminBookingListItem,
  type Paginated,
} from "@beeana/shared";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AdminSearch } from "@/components/admin/admin-search";
import { BookingStatusBadge } from "@/components/booking/booking-status-badge";
import { StatusTabs } from "@/components/layout/status-tabs";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { serverApiFetch } from "@/lib/api/server";
import { dayToDate } from "@/lib/calendar/month";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("adminBookings") };
}

type SearchParams = PageProps<"/[locale]/admin/bookings">["searchParams"];

/** Tab "Tất cả" không gửi bộ lọc trạng thái */
const ALL = "all";

/** Tra cứu đặt phòng (A5): lọc theo trạng thái, tìm theo mã, email khách/chủ nhà hoặc tên chỗ ở */
export default async function AdminBookingsPage({ searchParams }: { searchParams: SearchParams }) {
  const t = await getTranslations("AdminBookings");

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <BookingList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function BookingList({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const { shape } = adminBookingsQuerySchema;
  const status = shape.status.safeParse(first(params.status)).data;
  const q = shape.q.safeParse(first(params.q) || undefined).data || undefined;
  const cursor = shape.cursor.safeParse(first(params.cursor) || undefined).data;
  const baseQuery = { ...(status && { status }), ...(q && { q }) };
  const [page, t, format] = await Promise.all([
    serverApiFetch<Paginated<AdminBookingListItem>>(
      `/admin/bookings?${new URLSearchParams({ ...baseQuery, ...(cursor && { cursor }) })}`,
    ),
    getTranslations(),
    getFormatter(),
  ]);
  const name = (party: { firstName: string; lastName: string }) =>
    t("Common.fullName", { firstName: party.firstName, lastName: party.lastName });

  return (
    <div className="flex flex-col gap-4">
      <StatusTabs
        pathname="/admin/bookings"
        current={status ?? ALL}
        items={[
          { value: ALL, label: t("AdminBookings.all") },
          ...BOOKING_STATUSES.map((value) => ({ value, label: t(`Booking.status.${value}`) })),
        ]}
        query={q ? { q } : {}}
        label={t("AdminBookings.filter")}
      />
      <AdminSearch
        pathname="/admin/bookings"
        label={t("AdminBookings.search")}
        placeholder={t("AdminBookings.searchPlaceholder")}
        submit={t("AdminBookings.searchSubmit")}
      />
      {page.items.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-16 text-center text-muted-foreground">
          <p>{t("AdminBookings.empty")}</p>
        </div>
      ) : (
        <div className="rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("AdminBookings.booking")}</TableHead>
                <TableHead>{t("AdminBookings.guest")}</TableHead>
                <TableHead>{t("AdminBookings.host")}</TableHead>
                <TableHead>{t("AdminBookings.stay")}</TableHead>
                <TableHead className="text-right">{t("AdminBookings.total")}</TableHead>
                <TableHead>{t("AdminBookings.status")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {page.items.map((booking) => (
                <TableRow key={booking.id}>
                  <TableCell>
                    <Link href={`/admin/bookings/${booking.id}`} className="flex flex-col hover:underline">
                      <span className="font-mono font-medium">{booking.code}</span>
                      <span className="max-w-56 truncate text-muted-foreground">{booking.listing.title}</span>
                    </Link>
                  </TableCell>
                  <TableCell>
                    <span className="flex flex-col">
                      <span>{name(booking.guest)}</span>
                      <span className="text-muted-foreground">{booking.guest.email}</span>
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className="flex flex-col">
                      <span>{name(booking.host)}</span>
                      <span className="text-muted-foreground">{booking.host.email}</span>
                    </span>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {format.dateTimeRange(dayToDate(booking.checkIn), dayToDate(booking.checkOut), {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      timeZone: "UTC",
                    })}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {format.number(booking.totalPrice, { style: "currency", currency: booking.currency })}
                  </TableCell>
                  <TableCell>
                    <BookingStatusBadge status={booking.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <div className="flex justify-end gap-2">
        {cursor && (
          <Link
            href={{ pathname: "/admin/bookings", query: baseQuery }}
            className={buttonVariants({ variant: "ghost" })}
          >
            {t("Admin.users.firstPage")}
          </Link>
        )}
        {page.nextCursor && (
          <Link
            href={{ pathname: "/admin/bookings", query: { ...baseQuery, cursor: page.nextCursor } }}
            className={buttonVariants({ variant: "outline" })}
          >
            {t("Admin.users.nextPage")}
          </Link>
        )}
      </div>
    </div>
  );
}
