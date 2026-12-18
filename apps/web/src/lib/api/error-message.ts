import { ApiError } from "./client";

type ErrorKey = keyof IntlMessages["Errors"];
type IntlMessages = typeof import("../../../messages/vi.json");

/**
 * Chọn key dịch (namespace "Errors") cho một lỗi bất kỳ.
 * Mã chưa có bản dịch thì dùng "UNKNOWN".
 *
 * @example
 * const t = useTranslations("Errors");
 * const messages = useMessages();
 * toast.error(t(errorMessageKey(error, messages.Errors)));
 */
export function errorMessageKey(error: unknown, messages: Record<string, unknown>): ErrorKey {
  if (error instanceof ApiError && error.code in messages) {
    return error.code as ErrorKey;
  }
  return "UNKNOWN";
}
