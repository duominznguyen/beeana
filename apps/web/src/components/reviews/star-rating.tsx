import { StarIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Điểm 1–5 bằng sao (làm tròn). `label` là câu cho trình đọc màn hình, vd "4 trên 5 sao". */
export function StarRating({
  value,
  label,
  className,
}: {
  value: number;
  label: string;
  className?: string;
}) {
  const filled = Math.round(value);
  return (
    <span role="img" aria-label={label} className={cn("flex items-center gap-0.5", className)}>
      {[1, 2, 3, 4, 5].map((star) => (
        <StarIcon
          key={star}
          aria-hidden="true"
          className={cn(
            "size-3.5",
            star <= filled ? "fill-foreground text-foreground" : "fill-muted text-muted-foreground/40",
          )}
        />
      ))}
    </span>
  );
}
