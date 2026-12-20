"use client";

import { MESSAGE_MAX_LENGTH } from "@beeana/shared";
import { SendHorizontalIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, type FormEvent, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

/** Còn ít ký tự hơn mức này thì hiện số ký tự còn lại */
const COUNTER_FROM = 200;

interface MessageComposerProps {
  counterpartName: string;
  /** Nội dung đã bỏ khoảng trắng đầu cuối, không rỗng */
  onSend: (body: string) => void;
}

/**
 * Ô soạn tin: Enter gửi, Shift + Enter xuống dòng. Đang gõ bộ gõ tiếng Việt (IME, chưa chốt chữ)
 * thì Enter thuộc về bộ gõ, không gửi.
 */
export function MessageComposer({ counterpartName, onSend }: MessageComposerProps) {
  const t = useTranslations("Messages");
  const [value, setValue] = useState("");
  const hintId = useId();
  const body = value.trim();
  const remaining = MESSAGE_MAX_LENGTH - value.length;

  function submit() {
    if (body.length === 0 || body.length > MESSAGE_MAX_LENGTH) {
      return;
    }
    onSend(body.normalize("NFC"));
    setValue("");
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    submit();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229) {
      return;
    }
    event.preventDefault();
    submit();
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-1.5">
      <div className="flex items-end gap-2">
        <Textarea
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={handleKeyDown}
          rows={1}
          maxLength={MESSAGE_MAX_LENGTH}
          placeholder={t("composerPlaceholder")}
          aria-label={t("composerLabel", { name: counterpartName })}
          aria-describedby={hintId}
          className="max-h-40 min-h-11 resize-none"
        />
        <Button
          type="submit"
          size="icon-lg"
          className="size-11"
          disabled={body.length === 0}
          aria-label={t("send")}
        >
          <SendHorizontalIcon aria-hidden="true" />
        </Button>
      </div>
      <p id={hintId} className="flex justify-between gap-3 px-1 text-xs text-muted-foreground">
        <span className="hidden sm:inline">{t("composerHint")}</span>
        {remaining <= COUNTER_FROM && (
          <span className="ml-auto tabular-nums">{t("charactersLeft", { count: remaining })}</span>
        )}
      </p>
    </form>
  );
}
