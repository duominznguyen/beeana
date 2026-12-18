"use client";

import { UserRole, UserStatus } from "@beeana/shared";
import { SearchIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useRouter } from "@/i18n/navigation";

const ALL = "all";

/** Tìm kiếm và lọc danh sách người dùng; điều kiện nằm trên URL để chia sẻ được và giữ khi tải lại */
export function UserFilters() {
  const t = useTranslations("Admin");
  const router = useRouter();
  const params = useSearchParams();
  const [role, setRole] = useState(params.get("role") ?? ALL);
  const [status, setStatus] = useState(params.get("status") ?? ALL);

  const roleItems = [
    { value: ALL, label: t("users.all") },
    ...Object.values(UserRole).map((value) => ({ value, label: t(`role.${value}`) })),
  ];
  const statusItems = [
    { value: ALL, label: t("users.all") },
    ...Object.values(UserStatus).map((value) => ({ value, label: t(`status.${value}`) })),
  ];

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = String(new FormData(event.currentTarget).get("q") ?? "").trim();
    const query: Record<string, string> = {};
    if (q) query.q = q;
    if (role !== ALL) query.role = role;
    if (status !== ALL) query.status = status;
    router.push({ pathname: "/admin/users", query });
  }

  return (
    <form role="search" onSubmit={onSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <div className="flex flex-1 flex-col gap-1.5">
        <Label htmlFor="admin-users-q">{t("users.search")}</Label>
        <Input
          id="admin-users-q"
          name="q"
          type="search"
          defaultValue={params.get("q") ?? ""}
          placeholder={t("users.searchPlaceholder")}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label id="admin-users-role">{t("users.role")}</Label>
        <Select items={roleItems} value={role} onValueChange={(value) => setRole(value ?? ALL)}>
          <SelectTrigger className="w-full sm:w-40" aria-labelledby="admin-users-role">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {roleItems.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label id="admin-users-status">{t("users.status")}</Label>
        <Select items={statusItems} value={status} onValueChange={(value) => setStatus(value ?? ALL)}>
          <SelectTrigger className="w-full sm:w-44" aria-labelledby="admin-users-status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {statusItems.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Button type="submit">
        <SearchIcon data-icon="inline-start" aria-hidden="true" />
        {t("users.filter")}
      </Button>
    </form>
  );
}
