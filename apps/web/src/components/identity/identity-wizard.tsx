"use client";

import {
  IDENTITY_DOCUMENT_TYPES,
  IDENTITY_IMAGE_MAX_BYTES,
  IMAGE_CONTENT_TYPES,
  identityDocumentNeedsBack,
  identitySubmitSchema,
  identityUploadRequestSchema,
  type IdentityDocumentType,
  type IdentityImageKind,
  type ResumeStay,
} from "@beeana/shared";
import { ArrowLeftIcon, CheckCircle2Icon, ImageUpIcon, LockIcon, ShieldCheckIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { FormError } from "@/components/forms/form-error";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Spinner } from "@/components/ui/spinner";
import { useRouter } from "@/i18n/navigation";
import { apiFetch } from "@/lib/api/client";
import { useValidationMessage } from "@/lib/forms/messages";
import { useJsonForm } from "@/lib/forms/use-json-form";
import { uploadImage } from "@/lib/uploads/upload-image";
import { SelfieCamera } from "./selfie-camera";

const STEPS = ["intro", "document", "photos", "selfie", "details"] as const;
type Step = (typeof STEPS)[number];

interface UploadedImage {
  key: string;
  preview: string;
}

/**
 * Xác minh danh tính (C8), 5 bước: giới thiệu → loại giấy tờ → ảnh giấy tờ → selfie → thông tin.
 * Ảnh được upload ngay khi chọn/chụp, vào kho riêng tư; hồ sơ chỉ được tạo ở bước cuối.
 * `resumeStay`: kỳ ở khách đang đặt dở, gửi kèm hồ sơ để thông báo duyệt có link quay lại trang đặt.
 */
export function IdentityWizard({ resumeStay = null }: { resumeStay?: ResumeStay | null }) {
  const t = useTranslations("Identity");
  const router = useRouter();
  const validationMessage = useValidationMessage();
  const [step, setStep] = useState<Step>("intro");
  const [documentType, setDocumentType] = useState<IdentityDocumentType>("NATIONAL_ID");
  const [images, setImages] = useState<Partial<Record<IdentityImageKind, UploadedImage>>>({});
  const [uploading, setUploading] = useState<IdentityImageKind | null>(null);
  const [uploadError, setUploadError] = useState<unknown>(null);
  const [invalidFile, setInvalidFile] = useState<string>();
  const [legalFullName, setLegalFullName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [refreshing, startRefresh] = useTransition();
  const index = STEPS.indexOf(step);
  const needsBack = identityDocumentNeedsBack(documentType);

  // Giải phóng ảnh xem trước khi rời trang (ảnh bị thay đã được giải phóng lúc thay)
  const imagesRef = useRef(images);
  useEffect(() => {
    imagesRef.current = images;
  }, [images]);
  useEffect(
    () => () => {
      Object.values(imagesRef.current).forEach((image) => image && URL.revokeObjectURL(image.preview));
    },
    [],
  );

  const form = useJsonForm(identitySubmitSchema, async (data) => {
    await apiFetch("/me/identity-verification", { method: "POST", json: data });
    startRefresh(() => router.refresh());
  });

  async function upload(kind: IdentityImageKind, file: Blob) {
    setUploadError(null);
    setInvalidFile(undefined);
    const parsed = identityUploadRequestSchema.safeParse({ kind, contentType: file.type, size: file.size });
    if (!parsed.success) {
      setInvalidFile(validationMessage(parsed.error.issues[0]?.message));
      return;
    }
    setUploading(kind);
    try {
      const key = await uploadImage("/me/identity-verification/uploads", file, { kind });
      setImages((current) => {
        const previous = current[kind];
        if (previous) {
          URL.revokeObjectURL(previous.preview);
        }
        return { ...current, [kind]: { key, preview: URL.createObjectURL(file) } };
      });
    } catch (caught) {
      setUploadError(caught);
    } finally {
      setUploading(null);
    }
  }

  function clearImage(kind: IdentityImageKind) {
    setImages((current) => {
      const previous = current[kind];
      if (previous) {
        URL.revokeObjectURL(previous.preview);
      }
      return { ...current, [kind]: undefined };
    });
  }

  const canContinue =
    step === "photos"
      ? !!images.front && (!needsBack || !!images.back) && uploading === null
      : step === "selfie"
        ? !!images.selfie && uploading === null
        : true;

  function submit() {
    void form.run({
      documentType,
      frontImageKey: images.front?.key ?? "",
      backImageKey: needsBack ? (images.back?.key ?? null) : null,
      selfieImageKey: images.selfie?.key ?? "",
      legalFullName,
      dateOfBirth,
      resumeStay,
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <Progress value={((index + 1) / STEPS.length) * 100} aria-label={t("progress")} className="gap-0" />
      <p className="text-sm font-medium text-muted-foreground">
        {t("stepOf", { step: index + 1, total: STEPS.length })}
      </p>

      {step === "intro" && (
        <section className="flex flex-col gap-4">
          <h2 className="text-2xl font-semibold">{t("intro.title")}</h2>
          <p className="text-muted-foreground">
            {resumeStay ? t("intro.descriptionGuest") : t("intro.description")}
          </p>
          <ul className="flex flex-col gap-3">
            {(["document", "selfie", "details"] as const).map((item) => (
              <li key={item} className="flex items-start gap-3">
                <CheckCircle2Icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
                {t(`intro.${item}`)}
              </li>
            ))}
          </ul>
          <div className="flex items-start gap-3 rounded-xl bg-muted p-4 text-sm">
            <LockIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>{t("intro.privacy")}</p>
          </div>
        </section>
      )}

      {step === "document" && (
        <section className="flex flex-col gap-4">
          <h2 className="text-2xl font-semibold">{t("document.title")}</h2>
          <RadioGroup
            value={documentType}
            onValueChange={(value) => setDocumentType(value as IdentityDocumentType)}
            aria-label={t("document.title")}
            className="gap-3"
          >
            {IDENTITY_DOCUMENT_TYPES.map((type) => (
              <Label
                key={type}
                className="flex cursor-pointer items-start gap-3 rounded-xl border p-4 font-normal has-data-checked:border-foreground has-data-checked:bg-muted"
              >
                <RadioGroupItem value={type} className="mt-0.5" />
                <span className="flex flex-col gap-1">
                  <span className="font-medium">{t(`documentType.${type}`)}</span>
                  <span className="text-sm text-muted-foreground">{t(`document.hint.${type}`)}</span>
                </span>
              </Label>
            ))}
          </RadioGroup>
        </section>
      )}

      {step === "photos" && (
        <section className="flex flex-col gap-4">
          <h2 className="text-2xl font-semibold">{t("photos.title", { document: t(`documentType.${documentType}`) })}</h2>
          <p className="text-muted-foreground">{t("photos.description")}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <DocumentPhoto
              label={needsBack ? t("photos.front") : t("photos.passport")}
              image={images.front}
              busy={uploading === "front"}
              disabled={uploading !== null}
              onFile={(file) => upload("front", file)}
            />
            {needsBack && (
              <DocumentPhoto
                label={t("photos.back")}
                image={images.back}
                busy={uploading === "back"}
                disabled={uploading !== null}
                onFile={(file) => upload("back", file)}
              />
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            {t("photos.hint", { maxMb: IDENTITY_IMAGE_MAX_BYTES / 1024 / 1024 })}
          </p>
        </section>
      )}

      {step === "selfie" && (
        <section className="flex flex-col gap-4">
          <h2 className="text-2xl font-semibold">{t("selfie.title")}</h2>
          <p className="text-muted-foreground">{t("selfie.description")}</p>
          <SelfieCamera
            preview={images.selfie?.preview ?? null}
            busy={uploading === "selfie"}
            onCapture={(photo) => void upload("selfie", photo)}
            onRetake={() => clearImage("selfie")}
          />
        </section>
      )}

      {step === "details" && (
        <section className="flex flex-col gap-4">
          <h2 className="text-2xl font-semibold">{t("details.title")}</h2>
          <p className="text-muted-foreground">{t("details.description")}</p>
          <FormError error={form.error} />
          <TextField
            name="legalFullName"
            label={t("details.legalFullName")}
            autoComplete="name"
            value={legalFullName}
            onChange={(event) => setLegalFullName(event.target.value)}
            description={t("details.legalFullNameHint")}
            error={form.fieldErrors.legalFullName}
          />
          <TextField
            name="dateOfBirth"
            type="date"
            label={t("details.dateOfBirth")}
            autoComplete="bday"
            value={dateOfBirth}
            onChange={(event) => setDateOfBirth(event.target.value)}
            error={form.fieldErrors.dateOfBirth}
          />
          {(form.fieldErrors.frontImageKey || form.fieldErrors.backImageKey || form.fieldErrors.selfieImageKey) && (
            <p role="alert" className="text-sm text-destructive">
              {t("details.missingImages")}
            </p>
          )}
          <div className="flex items-start gap-3 rounded-xl bg-muted p-4 text-sm">
            <ShieldCheckIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>{t("details.consent")}</p>
          </div>
        </section>
      )}

      <FormError error={uploadError} />
      {invalidFile && (
        <p role="alert" className="text-sm text-destructive">
          {invalidFile}
        </p>
      )}

      <div className="flex items-center justify-between gap-3 border-t pt-4">
        {index > 0 ? (
          <Button type="button" variant="ghost" onClick={() => setStep(STEPS[index - 1])} disabled={form.pending}>
            <ArrowLeftIcon data-icon="inline-start" aria-hidden="true" />
            {t("back")}
          </Button>
        ) : (
          <span />
        )}
        {step === "details" ? (
          <Button type="button" onClick={submit} disabled={form.pending || refreshing}>
            {(form.pending || refreshing) && <Spinner data-icon="inline-start" aria-hidden="true" />}
            {t("submit")}
          </Button>
        ) : (
          <Button type="button" onClick={() => setStep(STEPS[index + 1])} disabled={!canContinue}>
            {step === "intro" ? t("start") : t("next")}
          </Button>
        )}
      </div>
    </div>
  );
}

function DocumentPhoto({
  label,
  image,
  busy,
  disabled,
  onFile,
}: {
  label: string;
  image?: UploadedImage;
  busy: boolean;
  disabled: boolean;
  onFile: (file: File) => void;
}) {
  const t = useTranslations("Identity.photos");
  return (
    <label className="flex cursor-pointer flex-col gap-2 has-disabled:cursor-not-allowed">
      <span className="text-sm font-medium">{label}</span>
      <span className="relative flex aspect-3/2 items-center justify-center overflow-hidden rounded-xl border-2 border-dashed bg-muted/40 transition-colors hover:border-foreground/40 has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- ảnh vừa chọn, chỉ hiện trên máy người dùng
          <img src={image.preview} alt="" className="size-full object-cover" />
        ) : (
          <span className="flex flex-col items-center gap-2 text-sm text-muted-foreground">
            <ImageUpIcon className="size-8" aria-hidden="true" />
            {t("pick")}
          </span>
        )}
        {busy && (
          <span className="absolute inset-0 flex items-center justify-center bg-background/70">
            <Spinner className="size-6" aria-hidden="true" />
          </span>
        )}
      </span>
      {image && <span className="text-sm text-muted-foreground">{t("replace")}</span>}
      <input
        type="file"
        accept={IMAGE_CONTENT_TYPES.join(",")}
        capture="environment"
        className="sr-only"
        disabled={disabled}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) {
            onFile(file);
          }
        }}
      />
    </label>
  );
}
