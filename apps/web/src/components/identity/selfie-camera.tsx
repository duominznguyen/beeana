"use client";

import { CameraIcon, RefreshCwIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

interface SelfieCameraProps {
  /** Ảnh đã chụp (object URL) để xem lại */
  preview: string | null;
  busy: boolean;
  onCapture: (photo: Blob) => void;
  onRetake: () => void;
}

/**
 * Chụp selfie trực tiếp bằng camera (C8): không cho chọn file có sẵn, để ảnh là của người
 * đang thao tác. Camera được tắt ngay sau khi chụp hoặc khi rời bước này.
 */
export function SelfieCamera({ preview, busy, onCapture, onRetake }: SelfieCameraProps) {
  const t = useTranslations("Identity.selfie");
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [state, setState] = useState<"idle" | "starting" | "live" | "denied" | "unsupported">("idle");
  /** Ảnh vừa chụp, hiện trong lúc chờ upload xong để khung không quay về trạng thái chưa chụp */
  const [captured, setCaptured] = useState<string | null>(null);

  function stop() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }

  useEffect(() => stop, []);
  useEffect(() => () => {
    if (captured) {
      URL.revokeObjectURL(captured);
    }
  }, [captured]);

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setState("unsupported");
      return;
    }
    setState("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setState("live");
    } catch {
      stop();
      setState("denied");
    }
  }

  function capture() {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) {
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d")?.drawImage(video, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (blob) {
          stop();
          setState("idle");
          setCaptured(URL.createObjectURL(blob));
          onCapture(blob);
        }
      },
      "image/jpeg",
      0.9,
    );
  }

  const shown = preview ?? (busy ? captured : null);
  if (shown) {
    return (
      <div className="flex flex-col items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element -- ảnh vừa chụp, chỉ hiện trên máy người dùng */}
        <img src={shown} alt={t("previewAlt")} className="aspect-4/3 w-full max-w-md rounded-2xl object-cover" />
        <Button type="button" variant="outline" disabled={busy} onClick={onRetake}>
          {busy ? <Spinner data-icon="inline-start" aria-hidden="true" /> : <RefreshCwIcon data-icon="inline-start" aria-hidden="true" />}
          {busy ? t("uploading") : t("retake")}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative flex aspect-4/3 w-full max-w-md items-center justify-center overflow-hidden rounded-2xl bg-muted">
        <video
          ref={videoRef}
          playsInline
          muted
          className={state === "live" ? "size-full -scale-x-100 object-cover" : "hidden"}
        />
        {state !== "live" && <CameraIcon className="size-12 text-muted-foreground" aria-hidden="true" />}
        {state === "live" && (
          <div
            className="pointer-events-none absolute inset-[12%] rounded-[50%] border-2 border-dashed border-white/80"
            aria-hidden="true"
          />
        )}
      </div>
      {(state === "denied" || state === "unsupported") && (
        <Alert variant="destructive" className="max-w-md">
          <AlertDescription>{t(state)}</AlertDescription>
        </Alert>
      )}
      {state === "live" ? (
        <Button type="button" onClick={capture}>
          <CameraIcon data-icon="inline-start" aria-hidden="true" />
          {t("capture")}
        </Button>
      ) : (
        <Button type="button" variant="outline" disabled={state === "starting"} onClick={start}>
          {state === "starting" && <Spinner data-icon="inline-start" aria-hidden="true" />}
          {t("start")}
        </Button>
      )}
    </div>
  );
}
