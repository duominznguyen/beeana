import "server-only";
import { cookies, headers } from "next/headers";
import { apiFetch, type ApiRequestInit } from "./client";

/** Cookie phiên do API đặt (tên mặc định của @nestjs/authentication) */
const SESSION_COOKIE = "__Host-sid";

/**
 * IP của người dùng (X-Forwarded-For do reverse proxy đặt), chuyển tiếp cho API để giới hạn tần suất
 * tính theo từng người, thay vì dồn mọi trang dựng trên server vào IP của server Next.
 * API chỉ tin header này khi request đến từ proxy tin cậy (TRUST_PROXY).
 */
async function forwardedFor(): Promise<Record<string, string>> {
  const value = (await headers()).get("x-forwarded-for");
  return value ? { "X-Forwarded-For": value } : {};
}

/**
 * Gọi API công khai từ Server Component (không gửi cookie), kèm IP của người dùng.
 * Đọc header của request nên phải nằm trong <Suspense> (Cache Components).
 */
export async function publicApiFetch<T>(path: string, init: ApiRequestInit = {}): Promise<T> {
  return apiFetch<T>(path, { ...init, headers: { ...init.headers, ...(await forwardedFor()) } });
}

/**
 * Gọi API từ Server Component, kèm cookie phiên của người đang xem trang và IP của họ.
 * Đọc cookie nên phải nằm trong <Suspense> (Cache Components).
 */
export async function serverApiFetch<T>(path: string, init: ApiRequestInit = {}): Promise<T> {
  const [cookieStore, forwarded] = await Promise.all([cookies(), forwardedFor()]);
  const session = cookieStore.get(SESSION_COOKIE);
  return apiFetch<T>(path, {
    ...init,
    headers: {
      ...init.headers,
      ...forwarded,
      ...(session && { Cookie: `${SESSION_COOKIE}=${session.value}` }),
    },
  });
}
