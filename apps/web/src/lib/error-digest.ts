/** Mã của lỗi từ server (cùng mã trong log của web), để người dùng báo lại khi cần hỗ trợ */
export function errorDigest(error: unknown): string | undefined {
  return error instanceof Error && "digest" in error && typeof error.digest === "string"
    ? error.digest
    : undefined;
}
