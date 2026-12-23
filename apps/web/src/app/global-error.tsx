"use client";

import "./globals.css";
import { TriangleAlertIcon } from "lucide-react";
import { useEffect } from "react";
import { buttonVariants } from "@/components/ui/button";
import { errorDigest } from "@/lib/error-digest";
import { beVietnamPro } from "@/lib/fonts";

/**
 * Lỗi ở chính root layout: trang này thay cả root layout, không có next-intl, nên câu chữ viết thẳng
 * (Beeana chỉ có tiếng Việt; giữ giống ErrorPage trong messages/vi.json).
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = errorDigest(error);

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="vi" className={`${beVietnamPro.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <title>Đã có lỗi xảy ra · Beeana</title>
        <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col items-center justify-center gap-4 px-4 py-24 text-center sm:px-6">
          <TriangleAlertIcon className="size-12 text-primary" aria-hidden="true" />
          <h1 className="text-2xl font-semibold">Đã có lỗi xảy ra</h1>
          <p className="max-w-md text-muted-foreground">
            Trang này gặp sự cố ngoài ý muốn. Bạn thử lại, nếu vẫn lỗi hãy quay lại sau ít phút.
          </p>
          <div className="mt-2 flex flex-wrap justify-center gap-3">
            <button type="button" onClick={retry} className={buttonVariants()}>
              Thử lại
            </button>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- root layout đang lỗi: tải lại hẳn trang */}
            <a href="/" className={buttonVariants({ variant: "outline" })}>
              Về trang chủ
            </a>
          </div>
          {digest && <p className="text-xs text-muted-foreground">Mã lỗi: {digest}</p>}
        </main>
      </body>
    </html>
  );
}
