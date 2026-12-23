/**
 * Mã lỗi API dùng chung giữa backend và frontend (C6).
 * Backend chỉ trả mã + message tiếng Anh cho dev; frontend dịch theo mã để hiển thị cho người dùng.
 * Mã nghiệp vụ được thêm dần theo từng giai đoạn.
 */
export const ErrorCode = {
  BAD_REQUEST: 'BAD_REQUEST',
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  UNSUPPORTED_MEDIA_TYPE: 'UNSUPPORTED_MEDIA_TYPE',
  RATE_LIMITED: 'RATE_LIMITED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
  /** Chỉ phía client: không kết nối được tới API (mất mạng, API không chạy) */
  NETWORK_ERROR: 'NETWORK_ERROR',

  // Tài khoản (GĐ 1)
  /** Sai email hoặc mật khẩu (không nói rõ cái nào sai) */
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  EMAIL_TAKEN: 'EMAIL_TAKEN',
  EMAIL_NOT_VERIFIED: 'EMAIL_NOT_VERIFIED',
  EMAIL_ALREADY_VERIFIED: 'EMAIL_ALREADY_VERIFIED',
  ACCOUNT_SUSPENDED: 'ACCOUNT_SUSPENDED',
  /** Link xác minh email / đặt lại mật khẩu sai, đã dùng hoặc hết hạn */
  INVALID_LINK: 'INVALID_LINK',
  /** Đăng nhập Google thất bại (bị hủy, lỗi phía Google...) */
  OAUTH_FAILED: 'OAUTH_FAILED',
  /** Google chưa xác minh email của tài khoản Google này */
  OAUTH_EMAIL_UNVERIFIED: 'OAUTH_EMAIL_UNVERIFIED',
  /** Email đã có tài khoản mật khẩu chưa xác minh: phải đăng nhập bằng mật khẩu và xác minh trước */
  OAUTH_ACCOUNT_UNVERIFIED: 'OAUTH_ACCOUNT_UNVERIFIED',
  /** Tài khoản Google này đã gắn với một user khác */
  OAUTH_ACCOUNT_IN_USE: 'OAUTH_ACCOUNT_IN_USE',
  /** Admin không được tự khóa hoặc tự thu quyền admin của chính mình */
  CANNOT_MODIFY_SELF: 'CANNOT_MODIFY_SELF',
  /** File được báo đã upload nhưng không tìm thấy, sai chủ hoặc sai định dạng */
  UPLOAD_INVALID: 'UPLOAD_INVALID',

  // Listing (GĐ 2)
  /** Listing đang chờ duyệt hoặc bị admin ẩn nên chưa sửa được */
  LISTING_NOT_EDITABLE: 'LISTING_NOT_EDITABLE',
  /** Gửi duyệt khi còn bước chưa xong; issues liệt kê các bước thiếu */
  LISTING_INCOMPLETE: 'LISTING_INCOMPLETE',
  /** Thao tác không hợp với trạng thái hiện tại của listing (vd tạm ẩn listing nháp) */
  LISTING_STATUS_CONFLICT: 'LISTING_STATUS_CONFLICT',
  /** Vượt số ảnh tối đa, hoặc xóa ảnh làm listing đã duyệt còn dưới số ảnh tối thiểu */
  LISTING_PHOTO_LIMIT: 'LISTING_PHOTO_LIMIT',
  /** Chặn lịch trùng ngày đã có booking */
  CALENDAR_DATES_BOOKED: 'CALENDAR_DATES_BOOKED',

  // Khách tìm và xem (GĐ 3)
  /** Có đêm trong khoảng ngày đã kín (bị chặn hoặc đã có khách) */
  LISTING_DATES_UNAVAILABLE: 'LISTING_DATES_UNAVAILABLE',
  /** Số đêm ngoài khoảng tối thiểu/tối đa của listing */
  LISTING_NIGHTS_OUT_OF_RANGE: 'LISTING_NIGHTS_OUT_OF_RANGE',
  /** Số khách vượt sức chứa */
  LISTING_GUESTS_EXCEEDED: 'LISTING_GUESTS_EXCEEDED',
  /** Đã có số danh sách yêu thích tối đa */
  WISHLIST_LIMIT: 'WISHLIST_LIMIT',

  // Xác minh danh tính (GĐ 2)
  /** Đã có hồ sơ đang chờ duyệt */
  IDENTITY_PENDING_EXISTS: 'IDENTITY_PENDING_EXISTS',
  IDENTITY_ALREADY_VERIFIED: 'IDENTITY_ALREADY_VERIFIED',
  /** Admin duyệt/từ chối hồ sơ không còn ở trạng thái chờ duyệt */
  IDENTITY_STATUS_CONFLICT: 'IDENTITY_STATUS_CONFLICT',

  // Đặt phòng & thanh toán (GĐ 4)
  /** Khách chưa xác minh danh tính nên chưa hoàn tất được booking */
  IDENTITY_NOT_VERIFIED: 'IDENTITY_NOT_VERIFIED',
  /** Đặt chỗ ở của chính mình */
  BOOKING_OWN_LISTING: 'BOOKING_OWN_LISTING',
  /** Giá đã đổi so với giá khách thấy khi bấm đặt */
  BOOKING_PRICE_CHANGED: 'BOOKING_PRICE_CHANGED',
  /** Request to Book phải có lời nhắn cho host */
  BOOKING_MESSAGE_REQUIRED: 'BOOKING_MESSAGE_REQUIRED',
  /** Đang có quá nhiều booking chờ thanh toán */
  BOOKING_TOO_MANY_PENDING: 'BOOKING_TOO_MANY_PENDING',
  /** Thao tác không hợp với trạng thái hiện tại của booking (vd chấp nhận yêu cầu đã hết hạn) */
  BOOKING_STATUS_CONFLICT: 'BOOKING_STATUS_CONFLICT',
  /** Hết thời gian giữ lịch để thanh toán */
  BOOKING_PAYMENT_EXPIRED: 'BOOKING_PAYMENT_EXPIRED',
  /** Đã qua giờ nhận phòng nên không hủy được nữa */
  BOOKING_CANCEL_CLOSED: 'BOOKING_CANCEL_CLOSED',
  /** Lần thanh toán đã được xử lý (thành công, thất bại hoặc bị hủy) */
  PAYMENT_STATUS_CONFLICT: 'PAYMENT_STATUS_CONFLICT',

  // Nhắn tin (GĐ 5)
  /** Host nhắn tin cho chính chỗ ở của mình */
  MESSAGE_OWN_LISTING: 'MESSAGE_OWN_LISTING',

  // GĐ 6: đánh giá, payout
  /** Chuyến đi chưa hoàn tất nên chưa viết đánh giá được */
  REVIEW_NOT_OPEN: 'REVIEW_NOT_OPEN',
  REVIEW_WINDOW_CLOSED: 'REVIEW_WINDOW_CLOSED',
  /** Đánh giá đã công bố thì không sửa được nữa */
  REVIEW_ALREADY_PUBLISHED: 'REVIEW_ALREADY_PUBLISHED',
  REVIEW_RESPONSE_EXISTS: 'REVIEW_RESPONSE_EXISTS',
  PAYOUT_METHOD_LIMIT: 'PAYOUT_METHOD_LIMIT',

  // GĐ 7: báo cáo vi phạm, quản trị
  /** Đã có báo cáo đang chờ xử lý cho đối tượng này */
  REPORT_ALREADY_OPEN: 'REPORT_ALREADY_OPEN',
  /** Báo cáo chính mình hoặc nội dung của mình */
  REPORT_OWN_CONTENT: 'REPORT_OWN_CONTENT',
  /** Admin xử lý báo cáo đã được xử lý */
  REPORT_ALREADY_RESOLVED: 'REPORT_ALREADY_RESOLVED',
  /** Cách xử lý không dùng được cho đối tượng này (vd ẩn nội dung của một user) */
  REPORT_ACTION_UNAVAILABLE: 'REPORT_ACTION_UNAVAILABLE',
  AMENITY_KEY_TAKEN: 'AMENITY_KEY_TAKEN',
  /** Tiện nghi đang được listing dùng nên không xóa được (chỉ ẩn được) */
  AMENITY_IN_USE: 'AMENITY_IN_USE',
  /** Nhóm còn tiện nghi nên không xóa được */
  AMENITY_GROUP_NOT_EMPTY: 'AMENITY_GROUP_NOT_EMPTY',
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

/** Một lỗi validation của một trường, vd { path: "email", message: "Invalid email address" } */
export interface ValidationIssue {
  /** Đường dẫn tới trường lỗi, nối bằng dấu chấm, vd "rooms.0.beds". Rỗng nếu lỗi ở cấp gốc. */
  path: string;
  message: string;
}

/** Định dạng body của mọi response lỗi từ API */
export interface ApiErrorBody {
  error: {
    /** Một giá trị của ErrorCode, hoặc mã nghiệp vụ riêng của từng module */
    code: string;
    /** Mô tả cho dev (tiếng Anh), không hiển thị trực tiếp cho người dùng */
    message: string;
    /** Danh sách lỗi từng trường khi code = VALIDATION_FAILED */
    issues?: ValidationIssue[];
  };
}

export function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== 'object' || value === null || !('error' in value)) {
    return false;
  }
  const error = (value as { error: unknown }).error;
  return (
    typeof error === 'object' &&
    error !== null &&
    typeof (error as { code?: unknown }).code === 'string' &&
    typeof (error as { message?: unknown }).message === 'string'
  );
}
