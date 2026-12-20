import { NOTIFICATION_TYPES, notificationPath, type BookingNotificationData } from "@beeana/shared";
import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import messages from "../../../messages/vi.json";
import { notificationMessage, type NotificationFormatters } from "./message";

const format: NotificationFormatters = {
  stay: (checkIn, checkOut) => `${checkIn}→${checkOut}`,
  instant: (iso) => `@${iso}`,
  money: (amount, currency) => `${amount} ${currency}`,
};

const t = createTranslator({ locale: "vi", messages, namespace: "Notifications.messages" });

const booking: BookingNotificationData = {
  audience: "guest",
  bookingId: "b1",
  code: "BNA0000001",
  listingTitle: "Nhà gỗ",
  checkIn: "2027-01-04",
  checkOut: "2027-01-06",
  counterpartName: "Minh",
  currency: "VND",
};

function text(...args: Parameters<typeof notificationMessage>) {
  const { key, values } = notificationMessage(...args);
  return t(key, values);
}

describe("notificationMessage", () => {
  it("has a message for every key it can return", () => {
    for (const type of NOTIFICATION_TYPES) {
      const { key } = notificationMessage({ type, data: {} } as never, format);
      expect(messages.Notifications.messages).toHaveProperty(key);
    }
  });

  it("words booking events for the guest and for the host", () => {
    expect(text({ type: "BOOKING_CONFIRMED", data: booking }, format)).toContain(
      "Nhà gỗ (2027-01-04→2027-01-06)",
    );
    expect(text({ type: "BOOKING_CONFIRMED", data: { ...booking, audience: "host" } }, format)).toContain(
      "Minh đã đặt",
    );
    expect(
      text(
        {
          type: "BOOKING_REQUEST_RECEIVED",
          data: { ...booking, audience: "host", expiresAt: "2027-01-01T03:00:00Z" },
        },
        format,
      ),
    ).toContain("@2027-01-01T03:00:00Z");
  });

  it("tells who cancelled and how much is refunded", () => {
    const cancelled = { ...booking, cancelledBy: "guest" as const, refundAmount: 500 };
    expect(text({ type: "BOOKING_CANCELLED", data: cancelled }, format)).toContain("500 VND");
    expect(
      notificationMessage({ type: "BOOKING_CANCELLED", data: { ...cancelled, withdrawn: true } }, format).key,
    ).toBe("withdrawnGuest");
    expect(
      notificationMessage(
        { type: "BOOKING_CANCELLED", data: { ...booking, cancelledBy: "host", audience: "host" } },
        format,
      ).key,
    ).toBe("cancelledByHostHost");
  });

  it("offers to resume booking after identity approval", () => {
    const resume = {
      listingId: "l1",
      checkIn: "2027-01-04",
      checkOut: "2027-01-06",
      guests: 2,
      listingTitle: "Nhà gỗ",
    };
    const verified = { type: "IDENTITY_VERIFIED" as const, data: { resume } };
    expect(text(verified, format)).toContain("Nhà gỗ");
    expect(notificationPath(verified)).toBe("/book/l1?checkIn=2027-01-04&checkOut=2027-01-06&guests=2");
    expect(text({ type: "IDENTITY_VERIFIED", data: { publishedListings: 2 } }, format)).toContain("2 chỗ ở");
  });

  it("quotes new messages and counts them when there are several", () => {
    const data = {
      audience: "host" as const,
      conversationId: "c1",
      listingTitle: "Nhà gỗ",
      senderName: "Khoa",
      preview: "Nhà còn trống không?",
      count: 1,
    };
    expect(text({ type: "NEW_MESSAGE", data }, format)).toBe(
      "Khoa nhắn tin về Nhà gỗ: “Nhà còn trống không?”",
    );
    expect(text({ type: "NEW_MESSAGE", data: { ...data, count: 3 } }, format)).toContain("đã gửi 3 tin nhắn");
    expect(notificationPath({ type: "NEW_MESSAGE", data })).toBe("/host/inbox/c1");
  });

  it("explains listing moderation results", () => {
    const data = { listingId: "l1", listingTitle: "Nhà gỗ", reason: "Ảnh mờ" };
    expect(text({ type: "LISTING_REJECTED", data }, format)).toContain("Ảnh mờ");
    expect(text({ type: "PAYOUT_PAID", data: {} }, format)).toBe(messages.Notifications.messages.generic);
  });
});
