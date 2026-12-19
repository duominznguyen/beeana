import { MapPinIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { SearchBar } from "@/components/search/search-bar";
import { Link } from "@/i18n/navigation";
import { POPULAR_DESTINATIONS } from "@/lib/search/destinations";
import { EMPTY_SEARCH, serializeSearchState } from "@/lib/search/params";

export default async function HomePage() {
  const t = await getTranslations("Home");

  return (
    <div className="flex flex-1 flex-col">
      <section className="bg-linear-to-b from-accent/60 to-background px-4 pt-20 pb-16 sm:px-6">
        <div className="mx-auto flex w-full max-w-7xl flex-col items-center gap-8 text-center">
          <div className="flex flex-col items-center gap-4">
            <h1 className="max-w-2xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl">{t("title")}</h1>
            <p className="max-w-xl text-lg text-pretty text-muted-foreground">{t("subtitle")}</p>
          </div>
          <SearchBar />
        </div>
      </section>
      <section aria-labelledby="popular-destinations" className="mx-auto w-full max-w-7xl px-4 pb-20 sm:px-6">
        <h2 id="popular-destinations" className="mb-6 text-2xl font-semibold">
          {t("popularTitle")}
        </h2>
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {POPULAR_DESTINATIONS.map((destination) => (
            <li key={destination.name}>
              <Link
                href={`/search?${serializeSearchState({ ...EMPTY_SEARCH, place: destination.name, bbox: destination.bounds })}`}
                className="flex items-center gap-3 rounded-2xl border p-3 transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                  <MapPinIcon className="size-5" aria-hidden="true" />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-medium">{destination.name}</span>
                  <span className="truncate text-sm text-muted-foreground">{destination.context}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
