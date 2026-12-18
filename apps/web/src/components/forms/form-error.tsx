"use client";

import { CircleAlertIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useErrorMessage } from "@/lib/forms/messages";

/** Lỗi chung của form (không thuộc trường nào), dịch theo mã lỗi */
export function FormError({ error }: { error: unknown }) {
  const message = useErrorMessage();
  if (!error) {
    return null;
  }
  return (
    <Alert variant="destructive">
      <CircleAlertIcon />
      <AlertDescription>{message(error)}</AlertDescription>
    </Alert>
  );
}
