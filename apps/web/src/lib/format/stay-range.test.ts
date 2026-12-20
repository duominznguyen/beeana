import { describe, expect, it } from "vitest";
import { formatStayRange } from "./stay-range";

describe("formatStayRange", () => {
  it("passes UTC dates of the stay to the formatter", () => {
    const calls: [Date, Date][] = [];
    formatStayRange(
      {
        dateTimeRange: (start, end) => {
          calls.push([start as Date, end as Date]);
          return "";
        },
      },
      "2027-03-05",
      "2027-03-07",
    );
    expect(calls[0]?.map((date) => date.toISOString())).toEqual([
      "2027-03-05T00:00:00.000Z",
      "2027-03-07T00:00:00.000Z",
    ]);
  });

  it("uses plain spaces so server and browser output match", () => {
    const text = formatStayRange(
      { dateTimeRange: () => "5\u2009–\u20097 thg 3,\u202f2027" },
      "2027-03-05",
      "2027-03-07",
    );
    expect(text).toBe("5 – 7 thg 3, 2027");
  });
});
