"use client";

import { ErrorView } from "@/components/layout/error-view";
import { MAIN_CONTENT_ID } from "@/lib/site";

// Lỗi ở layout của từng khu vực (header, menu): trang lỗi thay cả khu vực, nên tự có thẻ <main>
export default function LocaleError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main id={MAIN_CONTENT_ID} className="flex flex-1 flex-col">
      <ErrorView error={error} retry={retry} />
    </main>
  );
}
