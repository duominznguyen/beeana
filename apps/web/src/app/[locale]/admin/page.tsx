import type { AdminOverview } from "@beeana/shared";
import { HouseIcon, IdCardIcon, UsersIcon, type LucideIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { serverApiFetch } from "@/lib/api/server";

// Báo cáo, cấu hình phí... được thêm vào đây ở các giai đoạn sau (docs/ROADMAP.md)
export default async function AdminOverviewPage() {
  const t = await getTranslations("Admin.overview");

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
      <Suspense
        fallback={
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className="h-44 rounded-xl" />
            ))}
          </div>
        }
      >
        <OverviewCards />
      </Suspense>
    </div>
  );
}

async function OverviewCards() {
  const [overview, t] = await Promise.all([
    serverApiFetch<AdminOverview>("/admin/overview"),
    getTranslations("Admin.overview"),
  ]);

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <OverviewCard
        icon={HouseIcon}
        title={t("listings")}
        value={overview.pendingListings}
        caption={t("listingsCaption", { published: overview.publishedListings })}
        description={t("listingsDescription")}
        href="/admin/listings"
        action={t("review")}
      />
      <OverviewCard
        icon={IdCardIcon}
        title={t("identity")}
        value={overview.pendingIdentityVerifications}
        caption={t("identityCaption")}
        description={t("identityDescription")}
        href="/admin/identity"
        action={t("review")}
      />
      <OverviewCard
        icon={UsersIcon}
        title={t("users")}
        value={overview.users}
        caption={t("usersCaption")}
        description={t("usersDescription")}
        href="/admin/users"
        action={t("open")}
      />
    </div>
  );
}

interface OverviewCardProps {
  icon: LucideIcon;
  title: string;
  value: number;
  caption: string;
  description: string;
  href: string;
  action: string;
}

function OverviewCard({ icon: Icon, title, value, caption, description, href, action }: OverviewCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Icon className="size-5 text-primary" aria-hidden="true" />
          <h2>{title}</h2>
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="flex items-end justify-between gap-4">
        <p className="flex flex-col">
          <span className="text-3xl font-semibold tabular-nums">{value}</span>
          <span className="text-sm text-muted-foreground">{caption}</span>
        </p>
        <Link href={href} className={buttonVariants({ variant: "outline" })}>
          {action}
        </Link>
      </CardContent>
    </Card>
  );
}
