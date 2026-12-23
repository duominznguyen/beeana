import type { MessageDto } from "@beeana/shared";
import { describe, expect, it } from "vitest";
import { groupByDay, laterInstant, mergeMessages, seenMarker, vietnamDay } from "./timeline";

function user(id: string, createdAt: string, sender: "guest" | "host"): MessageDto {
  return {
    id,
    conversationId: "c1",
    body: id,
    hidden: false,
    bookingId: null,
    createdAt,
    type: "USER",
    sender,
    data: null,
  };
}

function system(id: string, createdAt: string): MessageDto {
  return {
    id,
    conversationId: "c1",
    body: id,
    hidden: false,
    bookingId: "b1",
    createdAt,
    type: "SYSTEM",
    sender: null,
    data: {
      event: "BOOKING_CONFIRMED",
      bookingId: "b1",
      code: "BNA0000001",
      checkIn: "2027-01-04",
      checkOut: "2027-01-06",
      guestCount: 2,
    },
  };
}

describe("vietnamDay", () => {
  it("uses the Vietnam calendar day, not UTC", () => {
    expect(vietnamDay("2026-12-20T16:59:59.000Z")).toBe("2026-12-20");
    expect(vietnamDay("2026-12-20T17:00:00.000Z")).toBe("2026-12-21");
  });
});

describe("mergeMessages", () => {
  it("drops duplicates, keeps the newest copy and sorts oldest first", () => {
    const a = user("a", "2026-12-20T01:00:00.000Z", "guest");
    const b = user("b", "2026-12-20T02:00:00.000Z", "host");
    const c = user("c", "2026-12-20T03:00:00.000Z", "guest");
    const merged = mergeMessages([c, a], [b, { ...a, body: "edited" }]);
    expect(merged.map((message) => message.id)).toEqual(["a", "b", "c"]);
    expect(merged[0].body).toBe("edited");
  });

  it("orders messages sent in the same millisecond by id", () => {
    const at = "2026-12-20T01:00:00.000Z";
    expect(mergeMessages([user("m2", at, "guest")], [user("m1", at, "host")]).map((m) => m.id)).toEqual([
      "m1",
      "m2",
    ]);
  });
});

describe("groupByDay", () => {
  it("starts a new group when the Vietnam day changes", () => {
    const groups = groupByDay([
      user("a", "2026-12-20T10:00:00.000Z", "guest"),
      user("b", "2026-12-20T16:30:00.000Z", "host"),
      user("c", "2026-12-20T17:30:00.000Z", "guest"),
    ]);
    expect(groups.map((group) => [group.day, group.messages.map((m) => m.id)])).toEqual([
      ["2026-12-20", ["a", "b"]],
      ["2026-12-21", ["c"]],
    ]);
  });

  it("returns no groups for no messages", () => {
    expect(groupByDay([])).toEqual([]);
  });
});

describe("seenMarker", () => {
  const sent = user("mine", "2026-12-20T01:00:00.000Z", "guest");
  const later = user("mine-later", "2026-12-20T03:00:00.000Z", "guest");

  it("marks the last own message the other side has read", () => {
    expect(seenMarker([sent], "guest", "2026-12-20T02:00:00.000Z")).toBe("mine");
    expect(seenMarker([sent, later], "guest", "2026-12-20T02:00:00.000Z")).toBe("mine");
    expect(seenMarker([sent, later], "guest", "2026-12-20T03:00:00.000Z")).toBe("mine-later");
  });

  it("shows nothing before the other side reads", () => {
    expect(seenMarker([sent], "guest", null)).toBeNull();
    expect(seenMarker([sent], "guest", "2026-12-20T00:30:00.000Z")).toBeNull();
  });

  it("shows nothing once the other side has replied", () => {
    const reply = user("reply", "2026-12-20T02:00:00.000Z", "host");
    expect(seenMarker([sent, reply], "guest", "2026-12-20T02:00:00.000Z")).toBeNull();
    // Phía host: khách đọc trước khi host trả lời thì tin trả lời chưa được xem
    expect(seenMarker([sent, reply], "host", "2026-12-20T01:30:00.000Z")).toBeNull();
    expect(seenMarker([sent, reply], "host", "2026-12-20T02:00:00.000Z")).toBe("reply");
  });

  it("looks past system messages", () => {
    expect(
      seenMarker([sent, system("s", "2026-12-20T01:30:00.000Z")], "guest", "2026-12-20T02:00:00.000Z"),
    ).toBe("mine");
  });
});

describe("laterInstant", () => {
  it("picks the later instant and treats null as missing", () => {
    expect(laterInstant(null, null)).toBeNull();
    expect(laterInstant(null, "2026-12-20T01:00:00.000Z")).toBe("2026-12-20T01:00:00.000Z");
    expect(laterInstant("2026-12-20T02:00:00.000Z", "2026-12-20T01:00:00.000Z")).toBe(
      "2026-12-20T02:00:00.000Z",
    );
  });
});
