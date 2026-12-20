import type { ConversationLookup } from "@beeana/shared";
import { MailWarningIcon, MessageCircleIcon } from "lucide-react";
import { unstable_rethrow } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ResendVerificationButton } from "@/components/account/resend-verification-button";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { serverApiFetch } from "@/lib/api/server";
import { getCurrentUserOrNull } from "@/lib/auth/session";
import { ContactHostDialog } from "./contact-host-dialog";

interface ContactHostProps {
  listingId: string;
  hostId: string;
  hostName: string;
}

/** Hội thoại sẵn có của khách về chỗ ở này; lỗi thì coi như chưa có (gửi lại vẫn nối vào hội thoại cũ) */
async function existingConversation(listingId: string): Promise<string | null> {
  try {
    const lookup = await serverApiFetch<ConversationLookup>(
      `/conversations/lookup?${new URLSearchParams({ listingId })}`,
    );
    return lookup.id;
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}

/**
 * Nhắn tin cho chủ nhà từ trang chỗ ở (G7): chưa đăng nhập thì mời đăng nhập rồi quay lại,
 * đã có hội thoại thì mở hội thoại, chưa xác minh email thì nhắc xác minh. Chủ nhà xem chỗ ở của mình
 * không thấy gì. Đọc phiên nên phải đặt trong <Suspense>.
 */
export async function ContactHost({ listingId, hostId, hostName }: ContactHostProps) {
  const [user, t, locale] = await Promise.all([
    getCurrentUserOrNull(),
    getTranslations("ListingPage"),
    getLocale(),
  ]);
  const icon = <MessageCircleIcon data-icon="inline-start" aria-hidden="true" />;

  if (!user) {
    return (
      <Link
        href={{ pathname: "/login", query: { next: `/${locale}/rooms/${listingId}` } }}
        className={buttonVariants({ variant: "outline", className: "w-fit" })}
      >
        {icon}
        {t("contactHostSignIn")}
      </Link>
    );
  }
  if (user.id === hostId) {
    return null;
  }

  const conversationId = await existingConversation(listingId);
  if (conversationId) {
    return (
      <Link
        href={`/messages/${conversationId}`}
        className={buttonVariants({ variant: "outline", className: "w-fit" })}
      >
        {icon}
        {t("contactHostOpen", { name: hostName })}
      </Link>
    );
  }

  if (!user.emailVerified) {
    const tBanner = await getTranslations("EmailBanner");
    return (
      <div className="flex flex-col items-start gap-2 rounded-xl border p-4 text-sm">
        <p className="flex items-start gap-2">
          <MailWarningIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t("contactHostVerifyEmail", { name: hostName, email: user.email })}
        </p>
        <ResendVerificationButton
          variant="outline"
          size="sm"
          label={tBanner("resend")}
          sentLabel={tBanner("sent")}
        />
      </div>
    );
  }

  return <ContactHostDialog listingId={listingId} hostName={hostName} />;
}
