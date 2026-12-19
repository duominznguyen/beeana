import { describe, expect, it } from "vitest";
import { monthCells } from "./month";
import { canCheckOut, pickDate, type StayRules } from "./stay-range";

const blocked = new Set(["2027-03-10", "2027-03-11"]);
const rules: StayRules = {
  today: "2027-03-02",
  isAvailable: (night) => !blocked.has(night),
  minNights: 2,
  maxNights: 7,
};

describe("pickDate", () => {
  it("chọn ngày nhận rồi ngày trả phòng", () => {
    const start = pickDate({ checkIn: null, checkOut: null }, "2027-03-05", rules);
    expect(start).toEqual({ checkIn: "2027-03-05", checkOut: null });
    expect(pickDate(start, "2027-03-08", rules)).toEqual({ checkIn: "2027-03-05", checkOut: "2027-03-08" });
  });

  it("ngày trả phòng không hợp lệ thì bắt đầu lại từ ngày đó", () => {
    const start = { checkIn: "2027-03-05", checkOut: null };
    // Chưa đủ 2 đêm
    expect(pickDate(start, "2027-03-06", rules)).toEqual({ checkIn: "2027-03-06", checkOut: null });
    // Trước ngày nhận phòng
    expect(pickDate(start, "2027-03-03", rules)).toEqual({ checkIn: "2027-03-03", checkOut: null });
  });

  it("không nhận phòng vào ngày đã qua hoặc đêm đã kín", () => {
    const empty = { checkIn: null, checkOut: null };
    expect(pickDate(empty, "2027-03-01", rules)).toBe(empty);
    expect(pickDate(empty, "2027-03-10", rules)).toBe(empty);
  });

  it("đã có đủ hai ngày thì bấm tiếp là chọn lại", () => {
    expect(pickDate({ checkIn: "2027-03-05", checkOut: "2027-03-08" }, "2027-03-20", rules)).toEqual({
      checkIn: "2027-03-20",
      checkOut: null,
    });
  });
});

describe("canCheckOut", () => {
  it("trả phòng được đúng ngày đầu tiên đã kín, không vượt qua đêm đã kín", () => {
    expect(canCheckOut("2027-03-07", "2027-03-10", rules)).toBe(true);
    expect(canCheckOut("2027-03-07", "2027-03-12", rules)).toBe(false);
  });

  it("theo số đêm tối thiểu và tối đa", () => {
    expect(canCheckOut("2027-03-12", "2027-03-13", rules)).toBe(false);
    expect(canCheckOut("2027-03-12", "2027-03-19", rules)).toBe(true);
    expect(canCheckOut("2027-03-12", "2027-03-20", rules)).toBe(false);
  });

  it("không có lịch trống thì mọi đêm đều trống", () => {
    expect(canCheckOut("2027-03-07", "2027-03-30", { today: "2027-03-01" })).toBe(true);
  });
});

describe("monthCells", () => {
  it("bắt đầu tuần từ thứ Hai", () => {
    // 1/3/2027 là thứ Hai, 1/8/2027 là Chủ nhật
    expect(monthCells({ year: 2027, month: 2 }).slice(0, 2)).toEqual(["2027-03-01", "2027-03-02"]);
    const august = monthCells({ year: 2027, month: 7 });
    expect(august.slice(0, 7)).toEqual([null, null, null, null, null, null, "2027-08-01"]);
    expect(august.at(-1)).toBe("2027-08-31");
  });
});
