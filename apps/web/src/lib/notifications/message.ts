import type { NotificationContent } from "@beeana/shared";
import type messages from "../../../messages/vi.json";

export type NotificationMessageKey = keyof (typeof messages)["Notifications"]["messages"];

/** Cách hiển thị ngày, mốc thời gian và tiền: component truyền vào (useFormatter), test truyền bản giả */
export interface NotificationFormatters {
  /** Khoảng ngày của kỳ ở, vd "4–6 thg 1, 2027" */
  stay: (checkIn: string, checkOut: string) => string;
  instant: (iso: string) => string;
  money: (amount: number, currency: string) => string;
}

export interface NotificationMessage {
  key: NotificationMessageKey;
  values: Record<string, string | number>;
}

/**
 * Câu hiển thị của một thông báo (namespace "Notifications.messages"), dựng từ `type` và `data`.
 * Đổi lời văn chỉ cần sửa messages, không đụng tới dữ liệu đã lưu.
 */
export function notificationMessage(
  notification: NotificationContent,
  format: NotificationFormatters,
): NotificationMessage {
  switch (notification.type) {
    case "BOOKING_CONFIRMED":
    case "BOOKING_REQUEST_RECEIVED":
    case "BOOKING_REQUEST_ACCEPTED":
    case "BOOKING_REQUEST_DECLINED":
    case "BOOKING_REQUEST_EXPIRED":
    case "BOOKING_CANCELLED": {
      const data = notification.data;
      const forGuest = data.audience === "guest";
      const values = {
        title: data.listingTitle,
        name: data.counterpartName,
        dates: format.stay(data.checkIn, data.checkOut),
        refund: format.money(data.refundAmount ?? 0, data.currency ?? "VND"),
        deadline: data.expiresAt ? format.instant(data.expiresAt) : "",
      };
      const key = ((): NotificationMessageKey => {
        switch (notification.type) {
          case "BOOKING_CONFIRMED":
            return forGuest ? "bookingConfirmedGuest" : "bookingConfirmedHost";
          case "BOOKING_REQUEST_RECEIVED":
            return "requestReceived";
          case "BOOKING_REQUEST_ACCEPTED":
            return "requestAccepted";
          case "BOOKING_REQUEST_DECLINED":
            return "requestDeclined";
          case "BOOKING_REQUEST_EXPIRED":
            return forGuest ? "requestExpiredGuest" : "requestExpiredHost";
          case "BOOKING_CANCELLED":
            if (data.withdrawn) {
              return forGuest ? "withdrawnGuest" : "withdrawnHost";
            }
            if (data.cancelledBy === "host") {
              return forGuest ? "cancelledByHostGuest" : "cancelledByHostHost";
            }
            return forGuest ? "cancelledByGuestGuest" : "cancelledByGuestHost";
        }
      })();
      return { key, values };
    }
    case "IDENTITY_VERIFIED": {
      const { resume, publishedListings } = notification.data;
      if (resume) {
        return {
          key: "identityVerifiedResume",
          values: { title: resume.listingTitle, dates: format.stay(resume.checkIn, resume.checkOut) },
        };
      }
      if (publishedListings) {
        return { key: "identityVerifiedPublished", values: { count: publishedListings } };
      }
      return { key: "identityVerified", values: {} };
    }
    case "IDENTITY_REJECTED":
      return { key: "identityRejected", values: { reason: notification.data.reason ?? "" } };
    case "LISTING_APPROVED":
    case "LISTING_PUBLISHED":
    case "LISTING_REJECTED":
    case "LISTING_SUSPENDED": {
      const keys = {
        LISTING_APPROVED: "listingApproved",
        LISTING_PUBLISHED: "listingPublished",
        LISTING_REJECTED: "listingRejected",
        LISTING_SUSPENDED: "listingSuspended",
      } as const;
      return {
        key: keys[notification.type],
        values: { title: notification.data.listingTitle, reason: notification.data.reason ?? "" },
      };
    }
    case "NEW_MESSAGE": {
      const { senderName, listingTitle, preview, count } = notification.data;
      return {
        key: count > 1 ? "newMessages" : "newMessage",
        values: { name: senderName, title: listingTitle, preview, count },
      };
    }
    case "REVIEW_REMINDER": {
      const data = notification.data;
      const forGuest = data.audience === "guest";
      const key = ((): NotificationMessageKey => {
        switch (data.reason) {
          case "COUNTERPART":
            return forGuest ? "reviewCounterpartGuest" : "reviewCounterpartHost";
          case "FINAL":
            return forGuest ? "reviewFinalGuest" : "reviewFinalHost";
          default:
            return forGuest ? "reviewReminderGuest" : "reviewReminderHost";
        }
      })();
      return {
        key,
        values: {
          title: data.listingTitle,
          name: data.counterpartName,
          dates: format.stay(data.checkIn, data.checkOut),
          deadline: data.deadline ? format.instant(data.deadline) : "",
        },
      };
    }
    case "REVIEW_PUBLISHED": {
      const data = notification.data;
      return {
        key: data.audience === "guest" ? "reviewPublishedGuest" : "reviewPublishedHost",
        values: { title: data.listingTitle, name: data.counterpartName },
      };
    }
    case "PAYOUT_PAID": {
      const { amount, currency, code, listingTitle } = notification.data;
      return {
        key: "payoutPaid",
        values: { amount: format.money(amount, currency), code, title: listingTitle },
      };
    }
    case "SUPERHOST_GRANTED":
      return { key: "superhostGranted", values: {} };
    case "SUPERHOST_REVOKED":
      return { key: "superhostRevoked", values: {} };
    default:
      return { key: "generic", values: {} };
  }
}
