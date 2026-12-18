import { describe, expect, it } from "vitest";
import { safeRedirectPath } from "./redirect";

describe("safeRedirectPath", () => {
  it("giữ đường dẫn nội bộ", () => {
    expect(safeRedirectPath("/vi/account?tab=1", "/vi")).toBe("/vi/account?tab=1");
  });

  it("bỏ link sang trang khác hoặc giá trị rỗng", () => {
    for (const value of [null, undefined, "", "https://evil.test", "//evil.test", "/\\evil.test", "vi"]) {
      expect(safeRedirectPath(value, "/vi")).toBe("/vi");
    }
  });
});
