/**
 * Chỉ nhận đường dẫn nội bộ ("/vi/account") cho tham số `next` sau khi đăng nhập,
 * để link đăng nhập không thể đưa người dùng sang trang khác (open redirect).
 */
export function safeRedirectPath(value: string | null | undefined, fallback: string): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return fallback;
  }
  return value;
}

/**
 * Tải lại hẳn trang đích. Dùng sau khi đăng nhập/đăng xuất để mọi phần của trang
 * (header, cache của router) được dựng lại theo phiên mới.
 * Promise không bao giờ xong, nên nút bấm vẫn ở trạng thái chờ cho tới khi trang chuyển.
 */
export function hardNavigate(url: string): Promise<never> {
  window.location.assign(url);
  return new Promise(() => {});
}
