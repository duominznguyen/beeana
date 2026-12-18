import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

/** Nút gửi form, hiện vòng xoay và khóa lại khi đang gửi */
export function SubmitButton({
  pending,
  children,
  ...props
}: ComponentProps<typeof Button> & { pending: boolean }) {
  return (
    <Button type="submit" disabled={pending} aria-busy={pending || undefined} {...props}>
      {pending && <Spinner data-icon="inline-start" aria-hidden="true" />}
      {children}
    </Button>
  );
}
