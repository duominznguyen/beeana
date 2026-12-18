"use client";

import type { ListingDetail, ListingStep } from "@beeana/shared";
import type { z } from "zod";
import { apiFetch } from "@/lib/api/client";
import { useJsonForm } from "@/lib/forms/use-json-form";

/** Lưu nháp một bước của wizard: kiểm tra bằng schema dùng chung rồi PATCH lên API */
export function useStepSave<S extends z.ZodType>(listingId: string, step: ListingStep, schema: S) {
  return useJsonForm(schema, (data) =>
    apiFetch<ListingDetail>(`/host/listings/${listingId}/${step}`, { method: "PATCH", json: data }),
  );
}
