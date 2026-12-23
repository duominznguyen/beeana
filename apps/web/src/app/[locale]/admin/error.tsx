"use client";

import { ErrorView } from "@/components/layout/error-view";

// Trang lỗi nằm trong layout của khu vực: header và menu vẫn còn để đi tiếp
export default function AreaError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorView error={error} retry={retry} />;
}
