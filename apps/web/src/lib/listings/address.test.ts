import { describe, expect, it } from "vitest";
import { joinAddress, parseAddress, type AddressComponent } from "./address";

const c = (long: string, types: string[], short = long): AddressComponent => ({ long, short, types });

describe("parseAddress", () => {
  it("tách địa chỉ có số nhà, phường, quận, thành phố", () => {
    const parsed = parseAddress(
      [
        c("12", ["street_number"]),
        c("Nguyễn Thái Học", ["route"]),
        c("Minh An", ["sublocality_level_1", "sublocality", "political"]),
        c("Hội An", ["administrative_area_level_2", "political"]),
        c("Quảng Nam", ["administrative_area_level_1", "political"]),
        c("Việt Nam", ["country", "political"], "VN"),
        c("560000", ["postal_code"]),
      ],
      "12 Nguyễn Thái Học, Minh An, Hội An, Quảng Nam, Việt Nam",
    );
    expect(parsed).toEqual({
      addressLine: "12 Nguyễn Thái Học",
      ward: "Minh An",
      district: "Hội An",
      province: "Quảng Nam",
      countryCode: "VN",
      postalCode: "560000",
    });
  });

  it("không có tên đường thì lấy phần đầu địa chỉ, không có quận thì để trống", () => {
    const parsed = parseAddress(
      [
        c("Phường Bến Thành", ["administrative_area_level_3", "political"]),
        c("Hồ Chí Minh", ["administrative_area_level_1", "political"]),
        c("Việt Nam", ["country"], "vn"),
      ],
      "Chợ Bến Thành, Phường Bến Thành, Hồ Chí Minh, Việt Nam",
    );
    expect(parsed.addressLine).toBe("Chợ Bến Thành");
    expect(parsed.ward).toBe("Phường Bến Thành");
    expect(parsed.district).toBe("");
    expect(parsed.countryCode).toBe("VN");
    expect(parsed.postalCode).toBeNull();
  });
});

describe("joinAddress", () => {
  it("bỏ qua phần trống", () => {
    expect(joinAddress({ addressLine: "5 Lê Lợi ", ward: "", district: "Quận 1", province: "Hồ Chí Minh" })).toBe(
      "5 Lê Lợi, Quận 1, Hồ Chí Minh",
    );
  });
});
