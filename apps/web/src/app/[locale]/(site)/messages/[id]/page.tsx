import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ConversationPage, ConversationSkeleton } from "@/components/messages/conversation-page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.pages");
  return { title: t("conversation"), robots: { index: false } };
}

type GuestConversationPageProps = PageProps<"/[locale]/messages/[id]">;

/** Hội thoại của khách với chủ nhà về một chỗ ở (G7) */
export default function GuestConversationPage({ params }: GuestConversationPageProps) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col px-4 py-6 sm:px-6 sm:py-8">
      <Suspense fallback={<ConversationSkeleton />}>
        <Conversation params={params} />
      </Suspense>
    </div>
  );
}

async function Conversation({ params }: Pick<GuestConversationPageProps, "params">) {
  const { id } = await params;
  return <ConversationPage id={id} role="guest" />;
}
