import type { ConversationStage } from "@beeana/shared";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";

const VARIANTS: Record<ConversationStage, "default" | "secondary" | "destructive" | "outline"> = {
  INQUIRY: "outline",
  PENDING: "secondary",
  UPCOMING: "default",
  CURRENT: "default",
  PAST: "outline",
  CANCELLED: "outline",
};

/** Giai đoạn của hội thoại: đang hỏi, chờ duyệt, sắp tới, đang ở, đã qua, đã hủy */
export function StageBadge({ stage }: { stage: ConversationStage }) {
  const t = useTranslations("Messages.stages");
  return <Badge variant={VARIANTS[stage]}>{t(stage)}</Badge>;
}
