import { UsersIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";

// Duyệt chỗ ở, báo cáo, cấu hình phí... được thêm vào đây ở các giai đoạn sau (docs/ROADMAP.md)
export default async function AdminOverviewPage() {
  const t = await getTranslations("Admin.overview");

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UsersIcon className="size-5 text-primary" aria-hidden="true" />
              <h2>{t("users")}</h2>
            </CardTitle>
            <CardDescription>{t("usersDescription")}</CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/admin/users" className={buttonVariants({ variant: "outline" })}>
              {t("open")}
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
