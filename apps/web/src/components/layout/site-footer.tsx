import { getTranslations } from "next-intl/server";

export async function SiteFooter() {
  const t = await getTranslations("Footer");

  return (
    <footer className="border-t bg-muted/40">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-2 px-4 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>{t("rights")}</p>
        <p className="flex gap-4 font-medium text-foreground">
          <span>{t("language")}</span>
          <span>{t("currency")}</span>
        </p>
      </div>
    </footer>
  );
}
