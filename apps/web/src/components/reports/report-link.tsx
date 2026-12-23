import type { ReportTargetType } from "@beeana/shared";
import { FlagIcon } from "lucide-react";
import { getLocale } from "next-intl/server";
import { Button, buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { getCurrentUserOrNull } from "@/lib/auth/session";
import { ReportDialog } from "./report-dialog";

const LINK_CLASS = "h-auto w-fit p-0 text-muted-foreground";

interface ReportLinkProps {
  targetType: ReportTargetType;
  targetId: string;
  /** Chủ của nội dung: chính họ không thấy nút báo cáo */
  ownerId: string;
  label: string;
  /** Trang quay lại sau khi đăng nhập (chưa có tiền tố ngôn ngữ), vd "/rooms/{id}" */
  returnTo: string;
}

/**
 * Nút "Báo cáo" dạng link nhỏ (C7). Chưa đăng nhập thì đưa tới trang đăng nhập rồi quay lại.
 * Đọc phiên nên phải đặt trong <Suspense>.
 */
export async function ReportLink({ targetType, targetId, ownerId, label, returnTo }: ReportLinkProps) {
  const [user, locale] = await Promise.all([getCurrentUserOrNull(), getLocale()]);
  const content = (
    <>
      <FlagIcon data-icon="inline-start" aria-hidden="true" />
      {label}
    </>
  );
  if (!user) {
    return (
      <Link
        href={{ pathname: "/login", query: { next: `/${locale}${returnTo}` } }}
        className={buttonVariants({ variant: "link", className: LINK_CLASS })}
      >
        {content}
      </Link>
    );
  }
  if (user.id === ownerId) {
    return null;
  }
  return (
    <ReportDialog
      targetType={targetType}
      targetId={targetId}
      trigger={<Button variant="link" className={LINK_CLASS} />}
    >
      {content}
    </ReportDialog>
  );
}
