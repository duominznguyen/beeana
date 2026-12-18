import { ErrorCode, isApiErrorBody, type ValidationIssue } from "@beeana/shared";

/** Lỗi khi gọi API. code dùng để dịch thông báo (messages/*.json → Errors) */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly issues?: ValidationIssue[],
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "ApiError";
  }
}

/** Tiền tố mà trình duyệt dùng để gọi API cùng origin (next.config.ts chuyển tiếp tới API_URL) */
export const BROWSER_API_BASE = "/api";

/**
 * Trình duyệt gọi qua /api trên chính trang web, nên cookie phiên tự được gửi kèm.
 * Code chạy trên server Next gọi thẳng API_URL và tự chuyển cookie (xem ./server.ts).
 */
export function getApiBaseUrl(): string {
  if (typeof window !== "undefined") {
    return BROWSER_API_BASE;
  }
  return process.env.API_URL ?? "http://localhost:4100";
}

export interface ApiRequestInit extends Omit<RequestInit, "body" | "headers"> {
  /** Body dạng object, tự chuyển sang JSON */
  json?: unknown;
  body?: BodyInit;
  headers?: Record<string, string>;
}

/**
 * Gọi API của Beeana. Response lỗi luôn được chuyển thành ApiError có mã (C6).
 * `path` bắt đầu bằng "/", vd "/me".
 */
export async function apiFetch<T>(path: string, init: ApiRequestInit = {}): Promise<T> {
  const { json, headers, body, ...rest } = init;

  let res: Response;
  try {
    res = await fetch(`${getApiBaseUrl()}${path}`, {
      ...rest,
      headers: {
        Accept: "application/json",
        ...(json !== undefined && { "Content-Type": "application/json" }),
        ...headers,
      },
      body: json !== undefined ? JSON.stringify(json) : body,
    });
  } catch (cause) {
    throw new ApiError(0, ErrorCode.NETWORK_ERROR, "Network request failed", undefined, { cause });
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const data: unknown = await res.json().catch(() => undefined);

  if (!res.ok) {
    if (isApiErrorBody(data)) {
      throw new ApiError(res.status, data.error.code, data.error.message, data.error.issues);
    }
    throw new ApiError(
      res.status,
      res.status >= 500 ? ErrorCode.INTERNAL_ERROR : ErrorCode.BAD_REQUEST,
      `Request failed with status ${res.status}`,
    );
  }

  return data as T;
}
