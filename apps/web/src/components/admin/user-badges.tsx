import type { UserRole, UserStatus } from "@beeana/shared";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";

export function RoleBadge({ role }: { role: UserRole }) {
  const t = useTranslations("Admin.role");
  return <Badge variant={role === "ADMIN" ? "default" : "outline"}>{t(role)}</Badge>;
}

export function StatusBadge({ status }: { status: UserStatus }) {
  const t = useTranslations("Admin.status");
  return <Badge variant={status === "SUSPENDED" ? "destructive" : "secondary"}>{t(status)}</Badge>;
}
