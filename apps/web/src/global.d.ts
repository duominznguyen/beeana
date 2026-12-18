import type { routing } from "@/i18n/routing";
import type messages from "../messages/vi.json";

// Kiểu cho next-intl: gõ sai key dịch hoặc locale sẽ báo lỗi lúc check-types
declare module "next-intl" {
  interface AppConfig {
    Locale: (typeof routing.locales)[number];
    Messages: typeof messages;
  }
}
