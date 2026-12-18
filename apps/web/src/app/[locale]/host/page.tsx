import { HomeIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/session";

// Trang "Hôm nay" của chủ nhà. Đăng chỗ ở, lịch, đặt phòng được làm từ GĐ 2 (docs/ROADMAP.md).
export default async function HostTodayPage() {
  const t = await getTranslations("Host");

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-10 sm:px-6">
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium text-muted-foreground">{t("today")}</p>
        <Suspense fallback={<Skeleton className="h-9 w-56" />}>
          <Greeting />
        </Suspense>
      </div>
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-16 text-center">
        <HomeIcon className="size-10 text-muted-foreground" aria-hidden="true" />
        <h2 className="text-lg font-semibold">{t("emptyTitle")}</h2>
        <p className="max-w-md text-muted-foreground">{t("empty")}</p>
      </div>
    </div>
  );
}

async function Greeting() {
  const [user, t] = await Promise.all([requireUser("/host"), getTranslations("Host")]);
  return <h1 className="text-3xl font-semibold tracking-tight">{t("greeting", { name: user.firstName })}</h1>;
}
