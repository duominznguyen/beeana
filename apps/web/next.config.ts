import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Đọc cấu hình i18n từ src/i18n/request.ts
const withNextIntl = createNextIntlPlugin();

/** Địa chỉ API mà server Next gọi tới (đọc lúc build, xem .env.example) */
const apiUrl = process.env.API_URL ?? "http://localhost:4100";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Trình duyệt gọi API cùng origin qua /api/*: cookie phiên là cookie của trang web, không cần CORS.
  // Khi deploy, reverse proxy chuyển /api/* sang API trước khi tới Next.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl}/:path*` }];
  },
};

export default withNextIntl(nextConfig);
