import type { MockPaymentSession } from "@beeana/shared";
import type { Metadata } from "next";
import { notFound, unstable_rethrow } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { MockGateway } from "@/components/booking/mock-gateway";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api/client";
import { serverApiFetch } from "@/lib/api/server";
import { requireUser } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("mockGateway"), robots: { index: false } };
}

type MockGatewayPageProps = PageProps<"/[locale]/payments/mock/[paymentId]">;

/** Cổng thanh toán giả lập (G5): chỉ khách của booking mở được, người khác thấy 404 */
export default function MockGatewayPage({ params }: MockGatewayPageProps) {
  return (
    <div className="mx-auto w-full max-w-lg px-4 py-8 sm:py-12">
      <Suspense fallback={<Skeleton className="h-[30rem] rounded-2xl" />}>
        <Gateway params={params} />
      </Suspense>
    </div>
  );
}

async function Gateway({ params }: Pick<MockGatewayPageProps, "params">) {
  const { paymentId } = await params;
  await requireUser(`/payments/mock/${paymentId}`);
  let session: MockPaymentSession;
  try {
    session = await serverApiFetch<MockPaymentSession>(`/payments/mock/${encodeURIComponent(paymentId)}`);
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof ApiError && (error.status === 400 || error.status === 404)) {
      notFound();
    }
    throw error;
  }
  // key: thử lại tạo lần thanh toán mới, trang mới bắt đầu từ trạng thái của lần đó
  return <MockGateway key={session.id} initial={session} />;
}
