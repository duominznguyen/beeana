import { ValidationMessage } from "@beeana/shared";
import { describe, expect, it } from "vitest";
import messages from "../../../messages/vi.json";

describe("Validation messages", () => {
  it("mọi key lỗi validation trong @beeana/shared đều có bản dịch tiếng Việt", () => {
    for (const key of Object.values(ValidationMessage)) {
      expect(messages.Validation).toHaveProperty(key);
    }
  });

  it("có thông báo chung cho lỗi không có key riêng", () => {
    expect(messages.Validation).toHaveProperty("invalid");
  });
});
