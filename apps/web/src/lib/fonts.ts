import { Be_Vietnam_Pro } from "next/font/google";

/** Font thiết kế cho tiếng Việt, hiển thị đủ dấu (ộ, ữ, ẳ...) */
export const beVietnamPro = Be_Vietnam_Pro({
  variable: "--font-sans",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});
