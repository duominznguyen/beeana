"use client";

import { SearchIcon } from "lucide-react";
import { useSearchParams } from "next/navigation";
import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useRouter } from "@/i18n/navigation";

interface AdminSearchProps {
  pathname: "/admin/listings" | "/admin/bookings";
  label: string;
  placeholder: string;
  submit: string;
}

/** Ô tìm kiếm của danh sách admin; giữ bộ lọc trạng thái hiện tại, bỏ con trỏ trang */
export function AdminSearch({ pathname, label, placeholder, submit }: AdminSearchProps) {
  const router = useRouter();
  const params = useSearchParams();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = String(new FormData(event.currentTarget).get("q") ?? "").trim();
    const query: Record<string, string> = {};
    const status = params.get("status");
    if (status) query.status = status;
    if (q) query.q = q;
    router.push({ pathname, query });
  }

  return (
    <form role="search" onSubmit={onSubmit} className="flex gap-2">
      <div className="relative flex-1">
        <SearchIcon
          className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          name="q"
          type="search"
          aria-label={label}
          defaultValue={params.get("q") ?? ""}
          placeholder={placeholder}
          className="pl-8"
        />
      </div>
      <Button type="submit" variant="outline">
        {submit}
      </Button>
    </form>
  );
}
