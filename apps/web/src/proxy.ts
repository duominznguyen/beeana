import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

// Next.js 16 đổi middleware.ts thành proxy.ts
export default createMiddleware(routing);

export const config = {
  // Bỏ qua /api, /trpc, /_next, /_vercel và các đường dẫn có dấu chấm (file tĩnh như favicon.ico).
  // Viết "\\." để regex nhận dấu chấm thật; "\." trong chuỗi JS chỉ còn "." (khớp mọi ký tự),
  // khi đó middleware chỉ chạy cho "/" và /login, /verify-email... không được thêm tiền tố ngôn ngữ.
  matcher: "/((?!api|trpc|_next|_vercel|.*\\..*).*)",
};
