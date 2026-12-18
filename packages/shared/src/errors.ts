/**
 * Mã lỗi API dùng chung giữa backend và frontend (C6).
 * Backend chỉ trả mã + message tiếng Anh cho dev; frontend dịch theo mã để hiển thị cho người dùng.
 * Mã nghiệp vụ (vd EMAIL_TAKEN) được thêm dần ở các giai đoạn sau.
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
