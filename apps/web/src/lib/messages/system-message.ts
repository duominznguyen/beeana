import type { ConversationRole, SystemMessageData } from "@beeana/shared";
import type messages from "../../../messages/vi.json";
import type { NotificationFormatters } from "@/lib/notifications/message";

export type SystemMessageKey = keyof (typeof messages)["Messages"]["system"];

export interface SystemMessageText {
  key: SystemMessageKey;
  values: Record<string, string | number>;
}

/** Câu theo người xem: [câu cho khách, câu cho host] */
const KEYS: Record<SystemMessageData["event"], readonly [SystemMessageKey, SystemMessageKey]> = {
  BOOKING_REQUESTED: ["requestedGuest", "requestedHost"],
  BOOKING_CONFIRMED: ["confirmedGuest", "confirmedHost"],
  REQUEST_ACCEPTED: ["acceptedGuest", "acceptedHost"],
  REQUEST_DECLINED: ["declinedGuest", "declinedHost"],
  REQUEST_EXPIRED: ["expiredGuest", "expiredHost"],
  REQUEST_WITHDRAWN: ["withdrawnGuest", "withdrawnHost"],
  CANCELLED_BY_GUEST: ["cancelledByGuestGuest", "cancelledByGuestHost"],
  CANCELLED_BY_HOST: ["cancelledByHostGuest", "cancelledByHostHost"],
};

/**
 * Câu của một tin hệ thống (namespace "Messages.system"), dựng từ `data` theo vai người xem:
 * cùng một sự kiện, khách đọc "Bạn đã hủy…", host đọc "{tên khách} đã hủy…".
 * `counterpartName` là tên bên kia của người xem.
 */
export function systemMessageText(
  data: SystemMessageData,
  viewer: ConversationRole,
  counterpartName: string,
  format: NotificationFormatters,
): SystemMessageText {
  const [guestKey, hostKey] = KEYS[data.event];
  return {
    key: viewer === "guest" ? guestKey : hostKey,
    values: {
      name: counterpartName,
      dates: format.stay(data.checkIn, data.checkOut),
      guests: data.guestCount,
      refund: format.money(data.refundAmount ?? 0, data.currency ?? "VND"),
      deadline: data.expiresAt ? format.instant(data.expiresAt) : "",
      hasDeadline: data.expiresAt ? "yes" : "no",
    },
  };
}
