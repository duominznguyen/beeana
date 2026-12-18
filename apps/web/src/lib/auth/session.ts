import "server-only";
import type { CurrentUser } from "@beeana/shared";
import { notFound, unstable_rethrow } from "next/navigation";
import { getLocale } from "next-intl/server";
import { cache } from "react";
import { redirect } from "@/i18n/navigation";
import { ApiError } from "@/lib/api/client";
import { serverApiFetch } from "@/lib/api/server";

/**
 * Người đang đăng nhập, null nếu chưa đăng nhập (hoặc phiên đã bị thu hồi, vd tài khoản bị khóa).
 * Gọi bao nhiêu lần trong một request cũng chỉ hỏi API một lần.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  try {
    return await serverApiFetch<CurrentUser>("/me");
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof ApiError && error.status === 401) {
      return null;
    }
    throw error;
  }
});

/**
 * Như getCurrentUser, nhưng API lỗi thì coi như chưa đăng nhập. Dùng cho phần phụ của trang
 * (header, lời nhắc xác minh email) để lỗi API không làm hỏng cả trang.
 */
export async function getCurrentUserOrNull(): Promise<CurrentUser | null> {
  try {
    return await getCurrentUser();
  } catch (error) {
    // Lỗi nội bộ của Next (vd prerender kết thúc trước khi fetch xong) phải được ném tiếp
    unstable_rethrow(error);
    console.error("Could not load the current user", error);
    return null;
  }
}

/**
 * Bắt buộc đăng nhập: chưa đăng nhập thì chuyển tới trang đăng nhập rồi quay lại `returnTo`
 * (đường dẫn không có tiền tố ngôn ngữ, vd "/account").
 */
export async function requireUser(returnTo: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    const locale = await getLocale();
    return redirect({ href: { pathname: "/login", query: { next: `/${locale}${returnTo}` } }, locale });
  }
  return user;
}

/** Chỉ admin. Người khác thấy trang 404, như thể khu vực quản trị không tồn tại. API vẫn tự kiểm tra quyền. */
export async function requireAdmin(returnTo: string): Promise<CurrentUser> {
  const user = await requireUser(returnTo);
  if (user.role !== "ADMIN") {
    notFound();
  }
  return user;
}
