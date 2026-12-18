/** Tên theo ngôn ngữ đang dùng (tiện nghi do admin quản lý), thiếu thì lấy tiếng Việt */
export function localized(name: Record<string, string>, locale: string) {
  return name[locale] ?? name.vi ?? Object.values(name)[0] ?? "";
}
