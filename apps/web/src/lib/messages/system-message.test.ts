import { SYSTEM_MESSAGE_EVENTS, type SystemMessageData } from "@beeana/shared";
import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import messages from "../../../messages/vi.json";
import type { NotificationFormatters } from "@/lib/notifications/message";
import { systemMessageText } from "./system-message";

const format: NotificationFormatters = {
  stay: (checkIn, checkOut) => `${checkIn}→${checkOut}`,
  instant: (iso) => `@${iso}`,
  money: (amount, currency) => `${amount} ${currency}`,
};

const t = createTranslator({ locale: "vi", messages, namespace: "Messages.system" });

const base: SystemMessageData = {
  event: "BOOKING_CONFIRMED",
  bookingId: "b1",
  code: "BNA0000001",
  checkIn: "2027-01-04",
  checkOut: "2027-01-06",
  guestCount: 2,
};

function text(data: SystemMessageData, viewer: "guest" | "host", name: string) {
  const { key, values } = systemMessageText(data, viewer, name, format);
  return t(key, values);
}

describe("systemMessageText", () => {
  it("has a distinct sentence for the guest and the host of every event", () => {
    for (const event of SYSTEM_MESSAGE_EVENTS) {
      const guest = systemMessageText({ ...base, event }, "guest", "Minh", format);
      const host = systemMessageText({ ...base, event }, "host", "Lan", format);
      expect(messages.Messages.system).toHaveProperty(guest.key);
      expect(messages.Messages.system).toHaveProperty(host.key);
      expect(guest.key).not.toBe(host.key);
      expect(text({ ...base, event }, "guest", "Minh")).toContain("2027-01-04→2027-01-06");
    }
  });

  it("names the other side from the viewer's point of view", () => {
    const requested = { ...base, event: "BOOKING_REQUESTED" as const, expiresAt: "2027-01-01T03:00:00Z" };
    expect(text(requested, "guest", "Minh")).toBe(
      "Bạn đã gửi yêu cầu đặt phòng 2027-01-04→2027-01-06 cho 2 khách. Chủ nhà sẽ trả lời trước @2027-01-01T03:00:00Z.",
    );
    expect(text(requested, "host", "Lan")).toBe(
      "Lan gửi yêu cầu đặt phòng 2027-01-04→2027-01-06 cho 2 khách. Hãy trả lời trước @2027-01-01T03:00:00Z.",
    );
    expect(text({ ...base, event: "REQUEST_ACCEPTED" }, "guest", "Minh")).toContain("Minh đã chấp nhận");
    expect(text({ ...base, event: "REQUEST_ACCEPTED" }, "host", "Lan")).toContain("Bạn đã chấp nhận");
  });

  it("leaves out the deadline when there is none", () => {
    expect(text({ ...base, event: "BOOKING_REQUESTED" }, "host", "Lan")).toBe(
      "Lan gửi yêu cầu đặt phòng 2027-01-04→2027-01-06 cho 2 khách.",
    );
  });

  it("tells the guest how much is refunded", () => {
    const cancelled = { ...base, refundAmount: 500000, currency: "VND" };
    expect(text({ ...cancelled, event: "CANCELLED_BY_GUEST" }, "guest", "Minh")).toContain("500000 VND");
    expect(text({ ...cancelled, event: "CANCELLED_BY_HOST" }, "guest", "Minh")).toContain(
      "Minh đã hủy đặt phòng 2027-01-04→2027-01-06. Bạn được hoàn toàn bộ 500000 VND.",
    );
    expect(text({ ...cancelled, event: "CANCELLED_BY_HOST" }, "host", "Lan")).toBe(
      "Bạn đã hủy đặt phòng 2027-01-04→2027-01-06 của Lan.",
    );
  });
});
