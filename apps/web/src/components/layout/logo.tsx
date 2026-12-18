import { HexagonIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Logo chữ "beeana" kèm hình tổ ong */
export function Logo({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-xl font-bold tracking-tight text-primary",
        className,
      )}
    >
      <HexagonIcon aria-hidden className="size-6 fill-primary/15" strokeWidth={2.25} />
      beeana
    </span>
  );
}
