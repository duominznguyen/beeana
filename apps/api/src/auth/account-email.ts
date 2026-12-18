/** Email trong body request (đã bỏ khoảng trắng, chữ thường, Unicode NFC), hoặc '' nếu không có. */
export function accountEmail(req: { body?: { email?: unknown } }): string {
  const email = req.body?.email;
  return typeof email === 'string' ? email.trim().normalize('NFC').toLowerCase() : '';
}
