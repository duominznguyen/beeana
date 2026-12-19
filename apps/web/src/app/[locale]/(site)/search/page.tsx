import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { SearchView, SearchViewSkeleton } from "@/components/search/search-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("search") };
}

/** Kết quả tìm kiếm (G1): đọc URL và gọi API ở trình duyệt, nên chỉ phần khung được dựng sẵn */
export default function SearchPage() {
  return (
    <Suspense fallback={<SearchViewSkeleton />}>
      <SearchView />
    </Suspense>
  );
}
