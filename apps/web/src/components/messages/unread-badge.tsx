import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/** Số hội thoại chưa đọc cạnh một mục điều hướng; 0 thì không hiện */
export function UnreadBadge({ count, className }: { count: number; className?: string }) {
  const t = useTranslations("Messages");
  if (count === 0) {
    return null;
  }
  return (
    <span
      className={cn(
        "flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[0.65rem] leading-none font-semibold text-white",
        className,
      )}
    >
      <span aria-hidden="true">{count > 9 ? "9+" : count}</span>
      <span className="sr-only">{t("unreadCount", { count })}</span>
    </span>
  );
}
