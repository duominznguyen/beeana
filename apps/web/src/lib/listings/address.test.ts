import type { ReverseGeocodingResult } from "@beeana/shared";
import { describe, expect, it } from "vitest";
import { applyFoundAddress, joinAddress, type AddressFields } from "./address";

const empty: AddressFields = {
  addressLine: "",
  ward: "",
  district: "",
  province: "",
  countryCode: "VN",
  postalCode: null,
};

const found = (overrides: Partial<ReverseGeocodingResult> = {}): ReverseGeocodingResult => ({
  osmPlaceId: "N1",
  houseNumber: "145",
  road: "Trần Phú",
  ward: "Phường Hội An",
  district: null,
  province: "Đà Nẵng",
  countryCode: "VN",
  postalCode: "51319",
  ...overrides,
});

describe("applyFoundAddress", () => {
  it("điền đường, phường, tỉnh nhưng không tự điền số nhà của nhà bên cạnh", () => {
    expect(applyFoundAddress(empty, found())).toEqual({
      addressLine: "Trần Phú",
      ward: "Phường Hội An",
      district: "",
      province: "Đà Nẵng",
      countryCode: "VN",
      postalCode: "51319",
    });
  });

  it("giữ số nhà host đã gõ khi ghim vẫn ở trên cùng con đường", () => {
    const current = { ...empty, addressLine: "12 Trần Phú", ward: "Phường Hội An", district: "Hội An" };
    expect(applyFoundAddress(current, found())).toMatchObject({ addressLine: "12 Trần Phú", district: "Hội An" });
  });

  it("đổi sang đường mới và bỏ quận cũ khi ghim sang phường khác", () => {
    const current = { ...empty, addressLine: "12 Trần Phú", ward: "Phường Hội An", district: "Hội An" };
    const moved = applyFoundAddress(current, found({ road: "Nguyễn Thái Học", ward: "Phường Hội An Tây" }));
    expect(moved).toMatchObject({ addressLine: "Nguyễn Thái Học", ward: "Phường Hội An Tây", district: "" });
  });

  it("dùng số nhà + đường của gợi ý host vừa chọn", () => {
    expect(applyFoundAddress(empty, found(), "49 Nguyễn Thái Học").addressLine).toBe("49 Nguyễn Thái Học");
  });

  it("không tra được địa chỉ thì giữ nguyên các ô", () => {
    const current = { ...empty, addressLine: "12 Trần Phú", province: "Đà Nẵng" };
    expect(applyFoundAddress(current, null)).toEqual(current);
  });
});

describe("joinAddress", () => {
  it("bỏ các phần trống", () => {
    expect(
      joinAddress({ addressLine: "12 Trần Phú", ward: "Phường Hội An", district: "", province: "Đà Nẵng" }),
    ).toBe("12 Trần Phú, Phường Hội An, Đà Nẵng");
  });
});
