import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

/** Nội dung trang 404, dùng chung cho khu vực khách, chủ nhà và quản trị */
export async function NotFoundView() {
  const t = await getTranslations("NotFound");

  return (
    <section className="mx-auto flex w-full max-w-7xl flex-1 flex-col items-center justify-center gap-4 px-4 py-24 text-center sm:px-6">
      <p className="text-6xl font-bold text-primary">404</p>
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <p className="max-w-md text-muted-foreground">{t("description")}</p>
      <Link href="/" className={buttonVariants({ className: "mt-2" })}>
        {t("backHome")}
      </Link>
    </section>
  );
}
