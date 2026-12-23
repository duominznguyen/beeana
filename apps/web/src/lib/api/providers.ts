import "server-only";
import type { AuthProviders } from "@beeana/shared";
import { unstable_rethrow } from "next/navigation";
import { publicApiFetch } from "./server";

/** Các cách đăng nhập đang bật. API lỗi thì chỉ còn email/mật khẩu, trang vẫn hiện được. */
export async function getAuthProviders(): Promise<AuthProviders> {
  try {
    return await publicApiFetch<AuthProviders>("/auth/providers");
  } catch (error) {
    unstable_rethrow(error);
    return { google: false };
  }
}
