import { getTranslations } from "next-intl/server";

// Thanh tìm kiếm và danh sách chỗ ở được làm ở GĐ 3 (docs/ROADMAP.md)
export default async function HomePage() {
  const t = await getTranslations("Home");

  return (
    <section className="mx-auto flex w-full max-w-7xl flex-1 flex-col items-center justify-center gap-5 px-4 py-24 text-center sm:px-6">
      <span className="rounded-full bg-accent px-3 py-1 text-sm font-medium text-accent-foreground">
        {t("building")}
      </span>
      <h1 className="max-w-2xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
        {t("title")}
      </h1>
      <p className="max-w-xl text-lg text-pretty text-muted-foreground">{t("subtitle")}</p>
    </section>
  );
}
