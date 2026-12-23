import type { CancellationRule } from "@beeana/shared";
import { useTranslations } from "next-intl";
import { cancellationSentences } from "@/lib/cancellation/describe";

/**
 * Mô tả một quy tắc hủy bằng lời (A6): quy tắc hiện hành của chính sách, hoặc quy tắc đã chốt trên booking.
 * Dùng được ở cả Server Component và Client Component.
 */
export function CancellationRuleText({ rule }: { rule: CancellationRule }) {
  const t = useTranslations("CancellationRule.sentences");
  return cancellationSentences(rule)
    .map((sentence) => t(sentence.key, sentence.values))
    .join(" ");
}
