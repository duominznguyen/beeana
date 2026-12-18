import { notFound } from "next/navigation";

// Mọi đường dẫn không khớp route (vd /vi/abc) đều rơi vào đây và hiển thị trang 404 đã dịch
// ((site)/not-found.tsx). Với Partial Prerendering, nội dung 404 được tải qua RSC sau khung HTML.
export default function CatchAllPage() {
  notFound();
}
