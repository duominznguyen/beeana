import type { HostResponseStats } from "@beeana/shared";
import { useFormatter, useTranslations } from "next-intl";

/** Tỷ lệ và thời gian phản hồi 30 ngày gần nhất của host; không có lượt nào thì không hiện */
export function HostResponse({ stats }: { stats: HostResponseStats }) {
  const t = useTranslations("HostStats");
  const format = useFormatter();
  if (stats.responseRate === null) {
    return null;
  }
  return (
    <ul className="flex flex-col gap-0.5 text-sm text-muted-foreground">
      <li>{t("responseRate", { rate: format.number(stats.responseRate, { style: "percent" }) })}</li>
      {stats.responseTime && <li>{t(`responseTime.${stats.responseTime}`)}</li>}
    </ul>
  );
}
