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

/**
 * Server Component gọi API qua API_URL (địa chỉ nội bộ, nếu có), trình duyệt gọi qua NEXT_PUBLIC_API_URL.
 */
export function getApiBaseUrl(): string {
  const url =
    typeof window === "undefined"
      ? (process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL)
      : process.env.NEXT_PUBLIC_API_URL;
  if (!url) {
    throw new Error("NEXT_PUBLIC_API_URL is not set (see apps/web/.env.example)");
  }
  return url;
}

export interface ApiRequestInit extends Omit<RequestInit, "body"> {
  /** Body dạng object, tự chuyển sang JSON */
  json?: unknown;
  body?: BodyInit;
}

/**
 * Gọi API của Beeana. Response lỗi luôn được chuyển thành ApiError có mã (C6).
 * Gửi kèm cookie (credentials: "include") cho phiên đăng nhập.
 */
export async function apiFetch<T>(path: string, init: ApiRequestInit = {}): Promise<T> {
  const { json, headers, body, ...rest } = init;

  let res: Response;
  try {
    res = await fetch(new URL(path, getApiBaseUrl()), {
      credentials: "include",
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
