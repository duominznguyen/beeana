import { NotFoundView } from "@/components/layout/not-found-view";

// 404 trong khu vực chủ nhà và quản trị (vd không có quyền admin). Khu vực khách dùng (site)/not-found.tsx.
export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col">
      <NotFoundView />
    </main>
  );
}
