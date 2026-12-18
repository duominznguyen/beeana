/**
 * Ngôn ngữ được hỗ trợ (C6). Hiện chỉ có tiếng Việt; thêm ngôn ngữ mới thì thêm vào mảng này
 * và thêm file messages tương ứng ở apps/web.
 */
export const SUPPORTED_LOCALES = ['vi'] as const;

export type Locale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'vi';

/**
 * Văn bản theo ngôn ngữ cho dữ liệu do admin quản lý (vd tên tiện nghi),
 * lưu trong cột Json, vd { "vi": "Bếp", "en": "Kitchen" }.
 * Cho phép có sẵn bản dịch của ngôn ngữ chưa bật trên giao diện.
 */
export type LocalizedText = { [DEFAULT_LOCALE]: string } & Partial<
  Record<string, string>
>;

/** Lấy văn bản theo ngôn ngữ; thiếu bản dịch thì dùng ngôn ngữ mặc định. */
export function localize(text: LocalizedText, locale: string): string {
  return text[locale] ?? text[DEFAULT_LOCALE];
}
