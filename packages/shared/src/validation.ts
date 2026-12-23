/*
 * Message của mỗi lỗi trong schema dùng chung là một key dịch (vd "passwordTooShort"): web dịch qua
 * namespace "Validation" trong messages, nên lỗi do API trả về và lỗi kiểm tra ngay trên form
 * hiển thị giống nhau.
 */

/** Key dịch của lỗi validation (namespace "Validation" ở web). Web có test bảo đảm key nào cũng có bản dịch. */
export const ValidationMessage = {
  required: 'required',
  tooLong: 'tooLong',
  emailInvalid: 'emailInvalid',
  passwordTooShort: 'passwordTooShort',
  passwordTooLong: 'passwordTooLong',
  imageTypeInvalid: 'imageTypeInvalid',
  imageTooLarge: 'imageTooLarge',
  /** Số nằm ngoài khoảng cho phép (số khách, số phòng...) */
  outOfRange: 'outOfRange',
  priceOutOfRange: 'priceOutOfRange',
  discountOutOfRange: 'discountOutOfRange',
  dateInvalid: 'dateInvalid',
  /** Khoảng ngày sai: ngày kết thúc trước ngày bắt đầu hoặc quá dài */
  dateRangeInvalid: 'dateRangeInvalid',
  dateInPast: 'dateInPast',
  timeInvalid: 'timeInvalid',
  minNightsAboveMax: 'minNightsAboveMax',
  /** Listing phải có ít nhất một giường */
  bedsRequired: 'bedsRequired',
  /** Chưa đủ 18 tuổi */
  tooYoung: 'tooYoung',
  /** CCCD và bằng lái cần ảnh mặt sau */
  backImageRequired: 'backImageRequired',
  /** Một bước của wizard đăng listing chưa xong (path là tên bước) */
  stepIncomplete: 'stepIncomplete',
  /** Chưa chấm sao (đánh giá) */
  ratingRequired: 'ratingRequired',
  /** Số tài khoản ngân hàng không hợp lệ */
  accountNumberInvalid: 'accountNumberInvalid',
  /** Các mức hoàn tiền phải xếp theo số giờ trước nhận phòng giảm dần */
  cancellationTierOrder: 'cancellationTierOrder',
  /** Mức hoàn tiền cuối cùng phải áp dụng tới giờ nhận phòng (0 giờ) */
  cancellationLastTier: 'cancellationLastTier',
  /** Tên icon không có trong bộ icon */
  iconInvalid: 'iconInvalid',
  /** Khóa chỉ gồm chữ thường, số và dấu gạch dưới */
  keyInvalid: 'keyInvalid',
} as const;
export type ValidationMessage = (typeof ValidationMessage)[keyof typeof ValidationMessage];
