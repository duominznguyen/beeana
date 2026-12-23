import type { Instrumentation } from "next";

/**
 * Lỗi khi server dựng trang, chạy Server Action hay Route Handler. Production: ghi một dòng JSON ra
 * stderr để gom chung với log JSON của API (khi dev, Next đã hiện lỗi trong terminal và trên trang).
 * `digest` là mã lỗi người dùng thấy trên trang lỗi.
 */
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  if (process.env.NODE_ENV !== "production") {
    return;
  }
  const requestId = request.headers["x-request-id"];
  console.error(
    JSON.stringify({
      level: "error",
      timestamp: new Date().toISOString(),
      context: "Next",
      message: error instanceof Error ? error.message : String(error),
      digest:
        typeof error === "object" && error !== null && "digest" in error ? String(error.digest) : undefined,
      stack: error instanceof Error ? error.stack : undefined,
      method: request.method,
      // Bỏ query: có thể chứa dữ liệu cá nhân
      path: request.path.split("?")[0],
      route: context.routePath,
      routeType: context.routeType,
      requestId: typeof requestId === "string" ? requestId : undefined,
    }),
  );
};
