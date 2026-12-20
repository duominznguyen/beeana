/** Room chứa mọi socket của một người dùng (mọi tab, mọi thiết bị) */
export function userRoom(userId: string): string {
  return `user:${userId}`;
}

/** Room chứa các socket mở bằng một phiên đăng nhập: đăng xuất phiên đó thì ngắt đúng các socket này */
export function sessionRoom(sessionId: string): string {
  return `session:${sessionId}`;
}
