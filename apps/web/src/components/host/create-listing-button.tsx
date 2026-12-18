"use client";

import type { ListingDetail } from "@beeana/shared";
import { PlusIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition, type ComponentProps } from "react";
import { FormError } from "@/components/forms/form-error";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useRouter } from "@/i18n/navigation";
import { apiFetch } from "@/lib/api/client";

/** Tạo listing nháp rồi mở bước đầu tiên của wizard */
export function CreateListingButton(props: Omit<ComponentProps<typeof Button>, "onClick">) {
  const t = useTranslations("HostListings");
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [navigating, startNavigation] = useTransition();
  const [error, setError] = useState<unknown>(null);
  const busy = pending || navigating;

  async function create() {
    setPending(true);
    setError(null);
    try {
      const listing = await apiFetch<ListingDetail>("/host/listings", { method: "POST" });
      startNavigation(() => router.push(`/host/listings/${listing.id}/edit/type`));
    } catch (caught) {
      setError(caught);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Button {...props} onClick={create} disabled={busy} aria-busy={busy || undefined}>
        {busy ? <Spinner data-icon="inline-start" aria-hidden="true" /> : <PlusIcon data-icon="inline-start" aria-hidden="true" />}
        {t("create")}
      </Button>
      <FormError error={error} />
    </div>
  );
}
