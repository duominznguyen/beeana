import type { UserProfile } from "@beeana/shared";
import { AwardIcon, BadgeCheckIcon, HouseIcon, StarIcon } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { cache, Suspense, type ReactNode } from "react";
import { HostResponse } from "@/components/listing/host-response";
import { ReportLink } from "@/components/reports/report-link";
import { UserReviews } from "@/components/reviews/user-reviews";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { UserAvatar } from "@/components/user-avatar";
import { ApiError } from "@/lib/api/client";
import { publicApiFetch } from "@/lib/api/server";

/** Hồ sơ công khai, không phụ thuộc người xem. 400 (id sai định dạng) hay 404 đều là trang 404. */
const getProfile = cache(async (id: string) => {
  try {
    return await publicApiFetch<UserProfile>(`/users/${encodeURIComponent(id)}`);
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
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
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
  const { hosting } = profile;

  return (
    <article className="flex flex-col gap-10 md:flex-row md:items-start md:gap-16">
      <div className="flex flex-col gap-5 md:sticky md:top-24 md:w-72 md:shrink-0">
        <div className="flex flex-col items-center gap-3 rounded-2xl border p-6 text-center shadow-sm">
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
        <Suspense fallback={null}>
          <div className="flex justify-center">
            <ReportLink
              targetType="USER"
              targetId={profile.id}
              ownerId={profile.id}
              label={t("report", { name })}
              returnTo={`/users/${profile.id}`}
            />
          </div>
        </Suspense>
        {hosting && (
          <section className="flex flex-col gap-3 rounded-2xl border p-6" aria-labelledby="hosting-title">
            <h2 id="hosting-title" className="font-semibold">
              {t("hostingTitle")}
            </h2>
            <ul className="flex flex-col gap-2 text-sm">
              {hosting.ratingAvg !== null && hosting.reviewCount > 0 && (
                <Stat icon={<StarIcon className="fill-current" />}>
                  {t("hostRating", {
                    rating: format.number(hosting.ratingAvg, { maximumFractionDigits: 2 }),
                    count: hosting.reviewCount,
                  })}
                </Stat>
              )}
              {hosting.listingCount > 0 && (
                <Stat icon={<HouseIcon />}>{t("listingCount", { count: hosting.listingCount })}</Stat>
              )}
            </ul>
            <HostResponse stats={hosting} />
          </section>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-8">
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">{t("about", { name })}</h2>
          {profile.bio ? (
            <p className="whitespace-pre-line text-pretty">{profile.bio}</p>
          ) : (
            <p className="text-muted-foreground">{t("noBio", { name })}</p>
          )}
        </section>
        {hosting && hosting.reviewCount > 0 && (
          <>
            <Separator />
            <ReviewsSection title={t("reviewsFromGuests", { count: hosting.reviewCount })}>
              <UserReviews userId={profile.id} about="host" name={name} />
            </ReviewsSection>
          </>
        )}
        {profile.guestReviewCount > 0 && (
          <>
            <Separator />
            <ReviewsSection title={t("reviewsFromHosts", { count: profile.guestReviewCount })}>
              <UserReviews userId={profile.id} about="guest" name={name} />
            </ReviewsSection>
          </>
        )}
      </div>
    </article>
  );
}

function Stat({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2">
      <span className="shrink-0 [&_svg]:size-4" aria-hidden="true">
        {icon}
      </span>
      {children}
    </li>
  );
}

function ReviewsSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-6">
      <h2 className="text-xl font-semibold">{title}</h2>
      <Suspense fallback={<Skeleton className="h-40 w-full" />}>{children}</Suspense>
    </section>
  );
}

function ProfileSkeleton() {
  return (
    <div className="flex flex-col gap-10 md:flex-row md:gap-16" aria-hidden="true">
      <Skeleton className="h-72 rounded-2xl md:w-72" />
      <div className="flex flex-1 flex-col gap-3">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    </div>
  );
}
