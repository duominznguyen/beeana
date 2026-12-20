import type { MockPaymentSession } from "@beeana/shared";

/**
 * Màn hình của cổng giả lập, suy ra từ phiên thanh toán và đồng hồ của trình duyệt:
 * - open: đang chờ khách chọn kết quả
 * - failed: lần vừa rồi bị từ chối, còn hạn thì thử lại được
 * - paid: đã thu tiền (Instant Book); authorized: đã giữ tiền, chờ chủ nhà (Request to Book)
 * - expired: hết giờ giữ chỗ, khách bấm hủy, hoặc khách đã đặt lại bằng một booking khác
 * - closed: booking đã sang trạng thái khác (vd chủ nhà từ chối), xem ở trang chuyến đi
 */
export type GatewayView = "open" | "failed" | "paid" | "authorized" | "expired" | "closed";

export function gatewayView(session: MockPaymentSession, now: Date): GatewayView {
  if (session.status === "CAPTURED") {
    return "paid";
  }
  if (session.status === "AUTHORIZED") {
    return "authorized";
  }
  const { booking } = session;
  if (booking.status === "AWAITING_PAYMENT") {
    // Server chưa kịp đánh dấu hết hạn (job chạy mỗi phút) nhưng giờ giữ chỗ đã qua
    if (booking.expiresAt === null || new Date(booking.expiresAt).getTime() <= now.getTime()) {
      return "expired";
    }
    return session.status === "PENDING" ? "open" : "failed";
  }
  if (booking.status === "EXPIRED" && session.status === "FAILED") {
    return "expired";
  }
  return "closed";
}

/** Thời gian còn lại dạng "14:05"; hết giờ thì "0:00" */
export function formatCountdown(remainingMs: number): string {
  const total = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}
