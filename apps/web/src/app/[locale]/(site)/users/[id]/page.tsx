import type { PublicProfile } from "@beeana/shared";
import { BadgeCheckIcon, AwardIcon } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { cache, Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { UserAvatar } from "@/components/user-avatar";
import { ApiError, apiFetch } from "@/lib/api/client";

/** Hồ sơ công khai, không phụ thuộc người xem. 400 (id sai định dạng) hay 404 đều là trang 404. */
const getProfile = cache(async (id: string) => {
  try {
    return await apiFetch<PublicProfile>(`/users/${encodeURIComponent(id)}`);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 400 || error.status === 404)) {
      notFound();
    }
    throw error;
  }
});

export async function generateMetadata({ params }: PageProps<"/[locale]/users/[id]">): Promise<Metadata> {
  const { id } = await params;
  const profile = await getProfile(id);
  return { title: profile.firstName };
}

export default function UserProfilePage({ params }: PageProps<"/[locale]/users/[id]">) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <Suspense fallback={<ProfileSkeleton />}>
        <Profile params={params} />
      </Suspense>
    </div>
  );
}

async function Profile({ params }: Pick<PageProps<"/[locale]/users/[id]">, "params">) {
  const { id } = await params;
  const [profile, t, format] = await Promise.all([getProfile(id), getTranslations("Profile"), getFormatter()]);
  const name = profile.firstName;

  return (
    <article className="flex flex-col gap-8 sm:flex-row sm:items-start">
      <div className="flex flex-col items-center gap-3 rounded-2xl border p-6 text-center shadow-sm sm:w-64">
        <UserAvatar user={profile} className="size-24 text-3xl" />
        <h1 className="text-2xl font-semibold">{name}</h1>
        <div className="flex flex-wrap justify-center gap-2">
          {profile.isSuperhost && (
            <Badge>
              <AwardIcon data-icon="inline-start" />
              {t("superhost")}
            </Badge>
          )}
          {profile.identityVerified && (
            <Badge variant="secondary">
              <BadgeCheckIcon data-icon="inline-start" />
              {t("identityVerified")}
            </Badge>
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          {t("joined", { date: format.dateTime(new Date(profile.joinedAt), { month: "long", year: "numeric" }) })}
        </p>
      </div>
      <section className="flex flex-1 flex-col gap-3">
        <h2 className="text-xl font-semibold">{t("about", { name })}</h2>
        {profile.bio ? (
          <p className="whitespace-pre-line text-pretty">{profile.bio}</p>
        ) : (
          <p className="text-muted-foreground">{t("noBio", { name })}</p>
        )}
      </section>
    </article>
  );
}

function ProfileSkeleton() {
  return (
    <div className="flex flex-col gap-8 sm:flex-row" aria-hidden="true">
      <Skeleton className="h-72 rounded-2xl sm:w-64" />
      <div className="flex flex-1 flex-col gap-3">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    </div>
  );
}
