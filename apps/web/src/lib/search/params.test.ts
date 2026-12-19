import { describe, expect, it } from "vitest";
import { EMPTY_SEARCH, countFilters, parseSearchState, serializeSearchState, type SearchState } from "./params";

const TODAY = "2027-03-02";
const parse = (query: string) => parseSearchState(new URLSearchParams(query), TODAY);

describe("parseSearchState", () => {
  it("URL trống là tìm kiếm trống", () => {
    expect(parse("")).toEqual(EMPTY_SEARCH);
  });

  it("đọc đủ các trường", () => {
    const state = parse(
      "place=%C4%90%C3%A0+L%E1%BA%A1t&bbox=108.36,11.86,108.56,12.02&checkIn=2027-03-05&checkOut=2027-03-08" +
        "&guests=3&priceMin=500000&priceMax=2000000&roomTypes=ENTIRE_PLACE&amenities=pool,wifi" +
        "&cancellationPolicies=FLEXIBLE&minBedrooms=2&instantBook=true&superhost=true&page=2",
    );
    expect(state).toMatchObject({
      place: "Đà Lạt",
      bbox: [108.36, 11.86, 108.56, 12.02],
      checkIn: "2027-03-05",
      checkOut: "2027-03-08",
      guests: 3,
      priceMin: 500_000,
      priceMax: 2_000_000,
      roomTypes: ["ENTIRE_PLACE"],
      amenities: ["pool", "wifi"],
      cancellationPolicies: ["FLEXIBLE"],
      minBedrooms: 2,
      minBeds: null,
      instantBook: true,
      superhost: true,
      page: 2,
    });
  });

  it("bỏ qua từng tham số sai, giữ các tham số đúng", () => {
    const state = parse("bbox=1,2,3&guests=abc&roomTypes=CASTLE,PRIVATE_ROOM&amenities=Wi-Fi,pool&page=999&minBeds=-1");
    expect(state.bbox).toBeNull();
    expect(state.guests).toBeNull();
    expect(state.roomTypes).toEqual(["PRIVATE_ROOM"]);
    expect(state.amenities).toEqual(["pool"]);
    expect(state.page).toBe(1);
    expect(state.minBeds).toBeNull();
  });

  it("chỉ nhận cặp ngày hợp lệ", () => {
    // Thiếu ngày trả phòng, ngày không có thật, ngày đã qua, trả phòng trước nhận phòng
    for (const query of [
      "checkIn=2027-03-05",
      "checkIn=2027-02-30&checkOut=2027-03-03",
      "checkIn=2027-03-01&checkOut=2027-03-03",
      "checkIn=2027-03-08&checkOut=2027-03-05",
    ]) {
      const state = parse(query);
      expect([state.checkIn, state.checkOut], query).toEqual([null, null]);
    }
  });

  it("khoảng giá ngược thì bỏ giá trần", () => {
    const state = parse("priceMin=900000&priceMax=100000");
    expect([state.priceMin, state.priceMax]).toEqual([900_000, null]);
  });

  it("gộp danh sách lặp key và bỏ trùng", () => {
    expect(parse("amenities=pool&amenities=wifi,pool").amenities).toEqual(["pool", "wifi"]);
  });
});

describe("serializeSearchState", () => {
  const state: SearchState = {
    ...EMPTY_SEARCH,
    place: "Đà Lạt",
    bbox: [108.360001, 11.86, 108.56, 12.02],
    checkIn: "2027-03-05",
    checkOut: "2027-03-08",
    guests: 2,
    amenities: ["pool"],
    instantBook: true,
    page: 3,
  };

  it("đọc lại ra đúng trạng thái", () => {
    expect(parse(serializeSearchState(state))).toEqual({ ...state, bbox: [108.36, 11.86, 108.56, 12.02] });
  });

  it("query cho API không có tên điểm đến và không ghi giá trị mặc định", () => {
    const query = new URLSearchParams(serializeSearchState({ ...state, page: 1 }, { forApi: true }));
    expect(query.has("place")).toBe(false);
    expect(query.has("page")).toBe(false);
    expect(query.has("superhost")).toBe(false);
    expect(query.get("bbox")).toBe("108.36,11.86,108.56,12.02");
  });

  it("để nguyên dấu phẩy cho URL dễ đọc", () => {
    expect(serializeSearchState(state)).toContain("bbox=108.36,11.86,108.56,12.02");
    expect(parse(serializeSearchState({ ...state, place: "Hội An, Đà Nẵng" })).place).toBe("Hội An, Đà Nẵng");
  });

  it("tìm kiếm trống ra chuỗi rỗng", () => {
    expect(serializeSearchState(EMPTY_SEARCH)).toBe("");
  });
});

describe("countFilters", () => {
  it("đếm khoảng giá là một bộ lọc", () => {
    expect(countFilters(EMPTY_SEARCH)).toBe(0);
    expect(
      countFilters({ ...EMPTY_SEARCH, priceMin: 1, priceMax: 2, amenities: ["pool", "wifi"], superhost: true }),
    ).toBe(4);
  });
});
