import { createNavigation } from "next-intl/navigation";
import { routing } from "./routing";

/** Dùng các hàm này thay cho next/link, next/navigation để link tự có tiền tố ngôn ngữ */
export const { Link, redirect, usePathname, useRouter, getPathname } =
  createNavigation(routing);
