import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from "@beeana/shared";
import { defineRouting } from "next-intl/routing";

/** URL luôn có tiền tố ngôn ngữ, vd /vi/rooms/123 (C6) */
export const routing = defineRouting({
  locales: SUPPORTED_LOCALES,
  defaultLocale: DEFAULT_LOCALE,
  localePrefix: "always",
});
