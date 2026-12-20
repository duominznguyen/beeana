/**
 * Cổng thanh toán (FEATURES mục 6): giữ tiền → thu tiền / hủy giữ tiền → hoàn tiền.
 * Hiện chỉ có bản giả lập (MockPaymentProvider). Thay bằng cổng thật thì chỉ thêm một bản cài đặt
 * mới, không phải sửa logic đặt phòng.
 */
export interface PaymentProvider {
  /** Tên lưu vào Payment.provider */
  readonly name: string;
  /** Giữ tiền trên phương thức của khách (chưa thu) */
  authorize(input: { amount: bigint; currency: string; reference: string }): Promise<{ providerRef: string }>;
  /** Thu khoản đã giữ */
  capture(providerRef: string, amount: bigint): Promise<void>;
  /** Hủy khoản đang giữ, trả lại cho khách */
  void(providerRef: string): Promise<void>;
  /** Hoàn một phần hoặc toàn bộ khoản đã thu */
  refund(providerRef: string, amount: bigint): Promise<{ providerRef: string }>;
}

export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');
