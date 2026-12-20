import type { MockPaymentSession } from "@beeana/shared";
import { describe, expect, it } from "vitest";
import { formatCountdown, gatewayView } from "./mock-gateway";

const now = new Date("2027-01-04T10:00:00Z");

function session(
  status: MockPaymentSession["status"],
  booking: Partial<MockPaymentSession["booking"]> = {},
): MockPaymentSession {
  return {
    id: "p1",
    status,
    amount: 1_200_000,
    currency: "VND",
    failureReason: null,
    intent: "CAPTURE",
    booking: {
      id: "b1",
      code: "BNA0000001",
      status: "AWAITING_PAYMENT",
      listingId: "l1",
      listingTitle: "Nhà gỗ",
      checkIn: "2027-02-01",
      checkOut: "2027-02-03",
      guestCount: 2,
      expiresAt: "2027-01-04T10:10:00Z",
      ...booking,
    },
  };
}

describe("gatewayView", () => {
  it("is open while the payment is pending and the hold has not run out", () => {
    expect(gatewayView(session("PENDING"), now)).toBe("open");
  });

  it("offers a retry after a declined attempt", () => {
    expect(gatewayView(session("FAILED"), now)).toBe("failed");
  });

  it("treats a hold that ran out as expired before the server job catches up", () => {
    const atDeadline = session("PENDING", { expiresAt: now.toISOString() });
    expect(gatewayView(atDeadline, now)).toBe("expired");
    expect(gatewayView(session("FAILED", { expiresAt: "2027-01-04T09:59:59Z" }), now)).toBe("expired");
  });

  it("shows the outcome once the money is captured or held", () => {
    expect(gatewayView(session("CAPTURED", { status: "CONFIRMED", expiresAt: null }), now)).toBe("paid");
    expect(
      gatewayView(session("AUTHORIZED", { status: "PENDING_HOST_APPROVAL", expiresAt: null }), now),
    ).toBe("authorized");
  });

  it("reports a cancelled or expired checkout as expired", () => {
    expect(gatewayView(session("FAILED", { status: "EXPIRED", expiresAt: null }), now)).toBe("expired");
  });

  it("sends anything else to the trip page", () => {
    expect(gatewayView(session("VOIDED", { status: "DECLINED", expiresAt: null }), now)).toBe("closed");
  });
});

describe("formatCountdown", () => {
  it("formats minutes and zero-padded seconds, rounding up partial seconds", () => {
    expect(formatCountdown(15 * 60_000)).toBe("15:00");
    expect(formatCountdown(65_001)).toBe("1:06");
    expect(formatCountdown(9_000)).toBe("0:09");
  });

  it("never goes below zero", () => {
    expect(formatCountdown(0)).toBe("0:00");
    expect(formatCountdown(-5_000)).toBe("0:00");
  });
});
