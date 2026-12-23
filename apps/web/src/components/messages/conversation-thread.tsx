"use client";

import {
  bookingPath,
  conversationPath,
  todayInVietnam,
  type ConversationDetail,
  type MessageDto,
  type Paginated,
} from "@beeana/shared";
import { ArrowLeftIcon, FlagIcon } from "lucide-react";
import { useFormatter, useLocale, useNow, useTranslations } from "next-intl";
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { ReportDialog } from "@/components/reports/report-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { UserAvatar } from "@/components/user-avatar";
import { Link } from "@/i18n/navigation";
import { ApiError, apiFetch } from "@/lib/api/client";
import { dayToDate } from "@/lib/calendar/month";
import { useErrorMessage } from "@/lib/forms/messages";
import { formatStayRange } from "@/lib/format/stay-range";
import { groupByDay, laterInstant, mergeMessages, seenMarker } from "@/lib/messages/timeline";
import { refreshUnreadConversations } from "@/lib/messages/unread-store";
import {
  useRealtimeConnected,
  useRealtimeEvent,
  useRealtimeReconnect,
} from "@/lib/realtime/use-realtime-event";
import { useReshow } from "@/lib/use-reshow";
import { MessageBubble } from "./message-bubble";
import { MessageComposer } from "./message-composer";
import { StageBadge } from "./stage-badge";
import { SystemMessage } from "./system-message";

/** Mất kết nối realtime thì hỏi tin mới qua REST theo chu kỳ này */
const POLL_MS = 15_000;
/** Cách đáy ít hơn mức này (px) thì coi như đang ở cuối: tin mới tới sẽ cuộn theo */
const BOTTOM_SLACK = 96;

interface PendingMessage {
  tempId: string;
  body: string;
  error: unknown;
}

interface ConversationThreadProps {
  conversation: ConversationDetail;
  /** Trang tin mới nhất, dựng sẵn ở server (mới nhất trước) */
  initial: Paginated<MessageDto>;
}

/**
 * Một hội thoại: tin cũ nhất ở trên, tin mới tới qua realtime, gửi tin hiện ngay (chờ server xác nhận),
 * "Đã xem" khi bên kia đọc. Mở trang hoặc có tin mới lúc tab đang hiện thì đánh dấu đã đọc.
 */
export function ConversationThread({ conversation, initial }: ConversationThreadProps) {
  const t = useTranslations("Messages");
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const errorMessage = useErrorMessage();
  const locale = useLocale();
  const connected = useRealtimeConnected();
  /** Phiên đăng nhập đã bị thu hồi (đăng xuất ở thiết bị khác): ngừng hỏi tin mới */
  const [signedOut, setSignedOut] = useState(false);
  const [detail, setDetail] = useState(conversation);
  const [messages, setMessages] = useState(() => mergeMessages([], initial.items));
  const [olderCursor, setOlderCursor] = useState(initial.nextCursor);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [olderError, setOlderError] = useState<unknown>(null);
  const [pending, setPending] = useState<PendingMessage[]>([]);
  const logRef = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const restoreScroll = useRef<{ height: number; top: number } | null>(null);
  const unreadWhileHidden = useRef(false);
  const knownIds = useRef(new Set<string>());
  const nextTempId = useRef(0);

  const { id, role, counterpart, listing, booking } = detail;
  const counterpartRole = role === "guest" ? "host" : "guest";
  const inboxHref = role === "host" ? "/host/inbox" : "/messages";

  const markRead = useCallback(() => {
    void apiFetch(`/conversations/${id}/read`, { method: "POST" })
      .then(refreshUnreadConversations)
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 401) {
          setSignedOut(true);
        }
      });
  }, [id]);

  /** Tin mới của bên kia: đọc ngay nếu đang nhìn trang, không thì đợi quay lại tab */
  function receivedFromCounterpart() {
    if (document.visibilityState === "visible") {
      markRead();
    } else {
      unreadWhileHidden.current = true;
    }
  }

  /** Tải lại tin mới nhất và thông tin hội thoại (sau khi mất kết nối, hoặc theo chu kỳ khi không có realtime) */
  async function syncLatest() {
    try {
      const [page, fresh] = await Promise.all([
        apiFetch<Paginated<MessageDto>>(`/conversations/${id}/messages`),
        apiFetch<ConversationDetail>(`/conversations/${id}`),
      ]);
      const missed = page.items.some(
        (message) =>
          !knownIds.current.has(message.id) && message.type === "USER" && message.sender === counterpartRole,
      );
      setMessages((current) => mergeMessages(current, page.items));
      setDetail((current) => ({
        ...fresh,
        counterpartLastReadAt: laterInstant(current.counterpartLastReadAt, fresh.counterpartLastReadAt),
      }));
      if (missed) {
        receivedFromCounterpart();
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setSignedOut(true);
      }
      // Lỗi khác: lần sau thử lại
    }
  }

  async function refreshDetail() {
    try {
      const fresh = await apiFetch<ConversationDetail>(`/conversations/${id}`);
      setDetail((current) => ({
        ...fresh,
        counterpartLastReadAt: laterInstant(current.counterpartLastReadAt, fresh.counterpartLastReadAt),
      }));
    } catch {
      // Giữ thông tin cũ
    }
  }

  useRealtimeEvent("message.created", ({ conversationId, message }) => {
    if (conversationId !== id) {
      return;
    }
    if (message.type === "USER" && message.sender === role) {
      // Tin mình vừa gửi tới trước phản hồi của request: bỏ bản đang chờ tương ứng
      setPending((current) => {
        const index = current.findIndex((item) => item.error === null && item.body === message.body);
        return index < 0 ? current : current.filter((_, position) => position !== index);
      });
    }
    setMessages((current) => mergeMessages(current, [message]));
    if (message.type === "SYSTEM") {
      // Sự kiện đặt phòng: giai đoạn và đặt phòng liên quan có thể đã đổi
      void refreshDetail();
    } else if (message.sender === counterpartRole) {
      // Gửi tin nghĩa là bên kia đã đọc tới lúc đó
      setDetail((current) => ({
        ...current,
        counterpartLastReadAt: laterInstant(current.counterpartLastReadAt, message.createdAt),
      }));
      receivedFromCounterpart();
    }
  });

  // Admin ẩn hoặc hiện lại một tin (A7): chỉ thay tin đang có trên màn hình
  useRealtimeEvent("message.updated", ({ conversationId, message }) => {
    if (conversationId === id) {
      setMessages((current) =>
        current.some((item) => item.id === message.id) ? mergeMessages(current, [message]) : current,
      );
    }
  });

  useRealtimeEvent("conversation.read", ({ conversationId, reader, lastReadAt }) => {
    if (conversationId === id && reader === counterpartRole) {
      setDetail((current) => ({
        ...current,
        counterpartLastReadAt: laterInstant(current.counterpartLastReadAt, lastReadAt),
      }));
    }
  });

  useRealtimeReconnect(() => void syncLatest());
  useReshow(() => void syncLatest());

  // Mở hội thoại là đã đọc
  useEffect(() => {
    markRead();
  }, [markRead]);

  // Quay lại tab sau khi có tin mới lúc tab bị ẩn
  useEffect(() => {
    function onVisibilityChange() {
      if (document.visibilityState === "visible" && unreadWhileHidden.current) {
        unreadWhileHidden.current = false;
        markRead();
      }
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [markRead]);

  // Không có realtime (proxy chặn, đang kết nối lại): hỏi tin mới theo chu kỳ
  const onPoll = useEffectEvent(() => void syncLatest());
  useEffect(() => {
    if (connected || signedOut) {
      return;
    }
    const timer = window.setInterval(() => onPoll(), POLL_MS);
    return () => window.clearInterval(timer);
  }, [connected, signedOut]);

  useEffect(() => {
    knownIds.current = new Set(messages.map((message) => message.id));
  }, [messages]);

  // Giữ chỗ đang đọc khi chèn tin cũ lên trên; đang ở cuối thì cuộn theo tin mới
  useLayoutEffect(() => {
    const log = logRef.current;
    if (!log) {
      return;
    }
    if (restoreScroll.current) {
      log.scrollTop = log.scrollHeight - restoreScroll.current.height + restoreScroll.current.top;
      restoreScroll.current = null;
    } else if (atBottom.current) {
      log.scrollTop = log.scrollHeight;
    }
  }, [messages, pending]);

  function handleScroll() {
    const log = logRef.current;
    if (log) {
      atBottom.current = log.scrollHeight - log.scrollTop - log.clientHeight < BOTTOM_SLACK;
    }
  }

  async function loadOlder() {
    if (!olderCursor) {
      return;
    }
    setLoadingOlder(true);
    setOlderError(null);
    try {
      const page = await apiFetch<Paginated<MessageDto>>(
        `/conversations/${id}/messages?cursor=${encodeURIComponent(olderCursor)}`,
      );
      const log = logRef.current;
      if (log) {
        restoreScroll.current = { height: log.scrollHeight, top: log.scrollTop };
      }
      setMessages((current) => mergeMessages(current, page.items));
      setOlderCursor(page.nextCursor);
    } catch (cause) {
      setOlderError(cause);
    } finally {
      setLoadingOlder(false);
    }
  }

  async function deliver(tempId: string, body: string) {
    try {
      const message = await apiFetch<MessageDto>(`/conversations/${id}/messages`, {
        method: "POST",
        json: { body },
      });
      setPending((current) => current.filter((item) => item.tempId !== tempId));
      setMessages((current) => mergeMessages(current, [message]));
    } catch (cause) {
      setPending((current) =>
        current.map((item) => (item.tempId === tempId ? { ...item, error: cause } : item)),
      );
      if (cause instanceof ApiError && cause.status === 401) {
        setSignedOut(true);
      }
    }
  }

  function send(body: string) {
    nextTempId.current += 1;
    const tempId = `pending-${nextTempId.current}`;
    atBottom.current = true;
    setPending((current) => [...current, { tempId, body, error: null }]);
    void deliver(tempId, body);
  }

  function resend(item: PendingMessage) {
    setPending((current) =>
      current.map((entry) => (entry.tempId === item.tempId ? { ...entry, error: null } : entry)),
    );
    void deliver(item.tempId, item.body);
  }

  function discard(item: PendingMessage) {
    setPending((current) => current.filter((entry) => entry.tempId !== item.tempId));
  }

  const today = todayInVietnam(now);
  const yesterday = todayInVietnam(new Date(now.getTime() - 86_400_000));
  function dayLabel(day: string) {
    if (day === today) {
      return t("today");
    }
    if (day === yesterday) {
      return t("yesterday");
    }
    return format.dateTime(dayToDate(day), { dateStyle: "full", timeZone: "UTC" });
  }
  const time = (iso: string) => format.dateTime(new Date(iso), { hour: "2-digit", minute: "2-digit" });
  const seenId = seenMarker(messages, role, detail.counterpartLastReadAt);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3 border-b pb-4">
        <Link
          href={inboxHref}
          aria-label={t("backToInbox")}
          className={buttonVariants({ variant: "ghost", size: "icon", className: "shrink-0 rounded-full" })}
        >
          <ArrowLeftIcon aria-hidden="true" />
        </Link>
        <Link href={`/users/${counterpart.id}`} className="shrink-0 rounded-full">
          <UserAvatar user={counterpart} className="size-10" />
        </Link>
        <div className="flex min-w-0 flex-1 flex-col">
          <h1 className="truncate font-semibold">
            <Link href={`/users/${counterpart.id}`} className="hover:underline">
              {counterpart.firstName}
            </Link>
          </h1>
          <p className="truncate text-sm text-muted-foreground">
            {listing.published ? (
              <Link href={`/rooms/${listing.id}`} className="hover:underline">
                {listing.title}
              </Link>
            ) : (
              listing.title
            )}
            {booking &&
              ` · ${t("bookingSummary", {
                dates: formatStayRange(format, booking.checkIn, booking.checkOut),
                guests: booking.guestCount,
              })}`}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row sm:items-center sm:gap-3">
          <StageBadge stage={detail.stage} />
          {booking && (
            <Link
              href={bookingPath(role, booking.id)}
              className="text-sm font-medium underline-offset-4 hover:underline"
            >
              {t("viewBooking")}
            </Link>
          )}
        </div>
      </div>
      {!listing.published && <p className="text-sm text-muted-foreground">{t("listingUnpublished")}</p>}

      <div
        ref={logRef}
        role="log"
        aria-label={t("logLabel", { name: counterpart.firstName })}
        tabIndex={0}
        onScroll={handleScroll}
        className="flex h-[60dvh] min-h-72 flex-col gap-4 overflow-y-auto rounded-2xl border p-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {olderCursor && (
          <div className="flex flex-col items-center gap-2">
            <Button variant="outline" size="sm" onClick={loadOlder} disabled={loadingOlder}>
              {t("loadOlder")}
            </Button>
            {olderError !== null && (
              <p role="alert" className="text-sm text-destructive">
                {errorMessage(olderError)}
              </p>
            )}
          </div>
        )}
        {messages.length === 0 && pending.length === 0 && (
          <p className="m-auto text-center text-sm text-muted-foreground">{t("noMessages")}</p>
        )}
        {groupByDay(messages).map((group) => (
          <section key={group.day} className="flex flex-col gap-3" aria-label={dayLabel(group.day)}>
            <div className="flex items-center gap-3 text-xs text-muted-foreground" aria-hidden="true">
              <span className="h-px flex-1 bg-border" />
              {dayLabel(group.day)}
              <span className="h-px flex-1 bg-border" />
            </div>
            {group.messages.map((message) =>
              message.type === "SYSTEM" ? (
                <SystemMessage
                  key={message.id}
                  data={message.data}
                  viewer={role}
                  counterpartName={counterpart.firstName}
                  time={time(message.createdAt)}
                  createdAt={message.createdAt}
                />
              ) : (
                <MessageBubble
                  key={message.id}
                  body={message.body}
                  hidden={message.hidden}
                  hiddenLabel={t("hiddenMessage")}
                  own={message.sender === role}
                  footer={
                    <>
                      <time dateTime={message.createdAt}>{time(message.createdAt)}</time>
                      {message.id === seenId && <span className="font-medium">{t("seen")}</span>}
                      {message.sender === counterpartRole && !message.hidden && (
                        <ReportDialog
                          targetType="MESSAGE"
                          targetId={message.id}
                          trigger={
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              className="text-muted-foreground"
                              aria-label={t("reportMessage")}
                            />
                          }
                        >
                          <FlagIcon aria-hidden="true" />
                        </ReportDialog>
                      )}
                    </>
                  }
                />
              ),
            )}
          </section>
        ))}
        {pending.map((item) => (
          <MessageBubble
            key={item.tempId}
            body={item.body}
            own
            failed={item.error !== null}
            footer={
              item.error === null ? (
                <span>{t("sending")}</span>
              ) : (
                <>
                  <span role="alert" className="text-destructive">
                    {t("sendFailed")} {errorMessage(item.error)}
                  </span>
                  <Button variant="link" size="xs" className="h-auto p-0" onClick={() => resend(item)}>
                    {t("resend")}
                  </Button>
                  <Button
                    variant="link"
                    size="xs"
                    className="h-auto p-0 text-muted-foreground"
                    onClick={() => discard(item)}
                  >
                    {t("discard")}
                  </Button>
                </>
              )
            }
          />
        ))}
      </div>

      {signedOut ? (
        <p role="alert" className="rounded-xl border px-4 py-3 text-sm">
          {t("signedOut")}{" "}
          <Link
            href={{ pathname: "/login", query: { next: `/${locale}${conversationPath(role, id)}` } }}
            className="font-medium underline underline-offset-4"
          >
            {t("signInAgain")}
          </Link>
        </p>
      ) : (
        <MessageComposer counterpartName={counterpart.firstName} onSend={send} />
      )}
    </div>
  );
}
