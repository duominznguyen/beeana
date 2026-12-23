import path from "node:path";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Đọc cấu hình i18n từ src/i18n/request.ts
const withNextIntl = createNextIntlPlugin();

/** Địa chỉ API mà server Next gọi tới (đọc lúc build, xem .env.example) */
const apiUrl = process.env.API_URL ?? "http://localhost:4100";

/**
 * Header bảo mật cho mọi trang (API tự đặt header của mình). HSTS do Caddy đặt khi chạy HTTPS.
 * Không đặt CSP chặn script: Next chèn script inline, bản đồ tải tile từ server khác.
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Không cho trang khác nhúng Beeana vào iframe (chống clickjacking)
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  // Camera: chụp ảnh chân dung khi xác minh danh tính (C8)
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  // Bản build tự chạy (node server.js) kèm đúng phần node_modules cần dùng, cho image Docker
  output: "standalone",
  // Monorepo: lần theo cả packages/shared và node_modules ở gốc repo
  outputFileTracingRoot: path.join(__dirname, "../.."),
  poweredByHeader: false,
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
  async headers() {
    // Trừ /api/*: response của API (chuyển tiếp khi dev) đã có header riêng
    return [{ source: "/((?!api/).*)", headers: securityHeaders }];
  },
};

export default withNextIntl(nextConfig);
