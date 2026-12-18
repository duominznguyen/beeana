import type { ListingStatus } from "@beeana/shared";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";

const VARIANTS: Record<ListingStatus, "default" | "secondary" | "destructive" | "outline"> = {
  DRAFT: "outline",
  PENDING_REVIEW: "secondary",
  APPROVED: "secondary",
  PUBLISHED: "default",
  REJECTED: "destructive",
  UNLISTED: "outline",
  SUSPENDED: "destructive",
};

export function ListingStatusBadge({ status }: { status: ListingStatus }) {
  const t = useTranslations("Listing.status");
  return <Badge variant={VARIANTS[status]}>{t(status)}</Badge>;
}
