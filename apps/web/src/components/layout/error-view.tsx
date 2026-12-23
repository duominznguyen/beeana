"use client";

import { TriangleAlertIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { errorDigest } from "@/lib/error-digest";

/** Nội dung trang lỗi (error.tsx), dùng chung cho khu vực khách, chủ nhà và quản trị */
export function ErrorView({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations("ErrorPage");
  const digest = errorDigest(error);

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <section className="mx-auto flex w-full max-w-7xl flex-1 flex-col items-center justify-center gap-4 px-4 py-24 text-center sm:px-6">
      <TriangleAlertIcon className="size-12 text-primary" aria-hidden="true" />
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <p className="max-w-md text-muted-foreground">{t("description")}</p>
      <div className="mt-2 flex flex-wrap justify-center gap-3">
        <Button onClick={retry}>{t("retry")}</Button>
        <Link href="/" className={buttonVariants({ variant: "outline" })}>
          {t("backHome")}
        </Link>
      </div>
      {digest && <p className="text-xs text-muted-foreground">{t("code", { digest })}</p>}
    </section>
  );
}
