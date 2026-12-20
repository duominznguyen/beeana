import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface MessageBubbleProps {
  body: string;
  /** Tin của người đang xem: nằm bên phải */
  own: boolean;
  /** Dòng nhỏ dưới tin: giờ gửi, "Đã xem", trạng thái gửi */
  footer?: ReactNode;
  failed?: boolean;
}

/**
 * Một tin nhắn. Chỉ hiển thị văn bản (React tự escape), giữ xuống dòng, không tự tạo link
 * để không dẫn khách ra ngoài nền tảng.
 */
export function MessageBubble({ body, own, footer, failed = false }: MessageBubbleProps) {
  return (
    <div className={cn("flex flex-col gap-1", own ? "items-end" : "items-start")}>
      <p
        className={cn(
          "max-w-[85%] rounded-2xl px-3.5 py-2 text-sm whitespace-pre-line [overflow-wrap:anywhere] sm:max-w-[70%]",
          own ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md bg-muted",
          failed && "opacity-60",
        )}
      >
        {body}
      </p>
      {footer && <div className="flex items-center gap-2 px-1 text-xs text-muted-foreground">{footer}</div>}
    </div>
  );
}
