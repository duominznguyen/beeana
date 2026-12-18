import "server-only";
import { cookies } from "next/headers";
import { apiFetch, type ApiRequestInit } from "./client";

/** Cookie phiên do API đặt (tên mặc định của @nestjs/authentication) */
const SESSION_COOKIE = "__Host-sid";

/**
 * Gọi API từ Server Component, kèm cookie phiên của người đang xem trang.
 * Đọc cookie nên phải nằm trong <Suspense> (Cache Components).
 */
export async function serverApiFetch<T>(path: string, init: ApiRequestInit = {}): Promise<T> {
  const session = (await cookies()).get(SESSION_COOKIE);
  return apiFetch<T>(path, {
    ...init,
    headers: {
      ...init.headers,
      ...(session && { Cookie: `${SESSION_COOKIE}=${session.value}` }),
    },
  });
}
