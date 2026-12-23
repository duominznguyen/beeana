import { NotFoundView } from "@/components/layout/not-found-view";
import { MAIN_CONTENT_ID } from "@/lib/site";

// 404 trong khu vực chủ nhà và quản trị (vd không có quyền admin). Khu vực khách dùng (site)/not-found.tsx.
export default function NotFound() {
  return (
    <main id={MAIN_CONTENT_ID} className="flex flex-1 flex-col">
      <NotFoundView />
    </main>
  );
}
