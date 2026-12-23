"use client";

import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "@beeana/shared";
import { FilterIcon, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Link, useRouter } from "@/i18n/navigation";
import { auditKey } from "./audit-labels";

const ALL = "all";

/** Lọc nhật ký theo hành động, loại đối tượng và khoảng ngày; điều kiện nằm trên URL */
export function AuditFilters() {
  const t = useTranslations("AdminAudit");
  const tAudit = useTranslations("Admin.audit");
  const router = useRouter();
  const params = useSearchParams();
  const [action, setAction] = useState(params.get("action") ?? ALL);
  const [entityType, setEntityType] = useState(params.get("entityType") ?? ALL);
  const actorId = params.get("actorId");
  const entityId = params.get("entityId");

  const actionItems = [
    { value: ALL, label: t("allActions") },
    ...AUDIT_ACTIONS.map((value) => {
      const key = auditKey({ action: value, metadata: null });
      return { value, label: key ? tAudit(key) : value };
    }),
  ];
  const entityItems = [
    { value: ALL, label: t("allEntities") },
    ...AUDIT_ENTITY_TYPES.map((value) => ({ value, label: t(`entities.${value}`) })),
  ];

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const query: Record<string, string> = {};
    if (action !== ALL) query.action = action;
    if (entityType !== ALL) query.entityType = entityType;
    for (const name of ["from", "to"] as const) {
      const value = String(data.get(name) ?? "");
      if (value) query[name] = value;
    }
    if (actorId) query.actorId = actorId;
    if (entityId) query.entityId = entityId;
    router.push({ pathname: "/admin/audit", query });
  }

  return (
    <form role="search" onSubmit={onSubmit} className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto_auto_auto] xl:items-end">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label id="audit-action">{t("action")}</Label>
          <Select items={actionItems} value={action} onValueChange={(value) => setAction(value ?? ALL)}>
            <SelectTrigger className="w-full" aria-labelledby="audit-action">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {actionItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label id="audit-entity">{t("entityType")}</Label>
          <Select
            items={entityItems}
            value={entityType}
            onValueChange={(value) => setEntityType(value ?? ALL)}
          >
            <SelectTrigger className="w-full" aria-labelledby="audit-entity">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {entityItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="audit-from">{t("from")}</Label>
          <Input id="audit-from" name="from" type="date" defaultValue={params.get("from") ?? ""} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="audit-to">{t("to")}</Label>
          <Input id="audit-to" name="to" type="date" defaultValue={params.get("to") ?? ""} />
        </div>
        <Button type="submit">
          <FilterIcon data-icon="inline-start" aria-hidden="true" />
          {t("apply")}
        </Button>
      </div>
      {(actorId || entityId || params.size > 0) && (
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          {actorId && <span>{t("actorFilter")}</span>}
          {entityId && <span>{t("entityFilter")}</span>}
          <Link href="/admin/audit" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            <XIcon data-icon="inline-start" aria-hidden="true" />
            {t("reset")}
          </Link>
        </div>
      )}
    </form>
  );
}
