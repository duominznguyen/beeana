import { ErrorCode } from "@beeana/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiFetch } from "./client";
import { errorMessageKey } from "./error-message";
import messages from "../../../messages/vi.json";

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function catchError(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError);
    return error as ApiError;
  }
  throw new Error("Expected the request to fail");
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("API_URL", "http://api.test");
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("apiFetch", () => {
  it("trên server gọi thẳng API_URL, gửi JSON và trả về dữ liệu", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { status: "ok" }));

    await expect(apiFetch("/health", { method: "POST", json: { a: 1 } })).resolves.toEqual({
      status: "ok",
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://api.test/health");
    expect(init?.body).toBe('{"a":1}');
    expect(init?.headers).toMatchObject({ "Content-Type": "application/json" });
  });

  it("trên trình duyệt gọi cùng origin qua /api", async () => {
    vi.stubGlobal("window", {});
    fetchMock.mockResolvedValue(jsonResponse(200, {}));

    await apiFetch("/me");
    expect(fetchMock.mock.calls[0][0]).toBe("/api/me");
  });

  it("chuyển body lỗi của API thành ApiError có mã và lỗi từng trường", async () => {
    const issues = [{ path: "email", message: "Invalid email address" }];
    fetchMock.mockResolvedValue(
      jsonResponse(400, {
        error: { code: ErrorCode.VALIDATION_FAILED, message: "Validation failed", issues },
      }),
    );

    const error = await catchError(apiFetch("/x"));
    expect(error).toMatchObject({ status: 400, code: ErrorCode.VALIDATION_FAILED, issues });
  });

  it("response lỗi không đúng định dạng (vd proxy trả HTML 502) thành INTERNAL_ERROR", async () => {
    fetchMock.mockResolvedValue(new Response("<html>Bad gateway</html>", { status: 502 }));

    const error = await catchError(apiFetch("/x"));
    expect(error).toMatchObject({ status: 502, code: ErrorCode.INTERNAL_ERROR });
  });

  it("mất kết nối thành NETWORK_ERROR", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));

    const error = await catchError(apiFetch("/x"));
    expect(error).toMatchObject({ status: 0, code: ErrorCode.NETWORK_ERROR });
  });

  it("trả undefined với 204 No Content", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(apiFetch("/x", { method: "DELETE" })).resolves.toBeUndefined();
  });
});

describe("errorMessageKey", () => {
  it("dùng mã lỗi làm key khi có bản dịch", () => {
    const error = new ApiError(409, ErrorCode.CONFLICT, "Conflict");
    expect(errorMessageKey(error, messages.Errors)).toBe("CONFLICT");
  });

  it("mã chưa có bản dịch hoặc lỗi không phải ApiError thì dùng UNKNOWN", () => {
    expect(errorMessageKey(new ApiError(400, "SOME_NEW_CODE", "x"), messages.Errors)).toBe(
      "UNKNOWN",
    );
    expect(errorMessageKey(new Error("boom"), messages.Errors)).toBe("UNKNOWN");
  });

  it("mọi mã lỗi chung trong @beeana/shared đều có bản dịch tiếng Việt", () => {
    for (const code of Object.values(ErrorCode)) {
      expect(messages.Errors).toHaveProperty(code);
    }
  });
});
