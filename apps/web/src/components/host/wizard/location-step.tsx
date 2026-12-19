"use client";

import { listingLocationSchema, type ListingDetail } from "@beeana/shared";
import { InfoIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { useCallback, useState } from "react";
import { TextField } from "@/components/forms/text-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { applyFoundAddress, joinAddress, type AddressFields } from "@/lib/listings/address";
import type { PickedLocation } from "./osm-location-picker";
import { StepForm } from "./step-form";
import { useStepSave } from "./use-step-save";

/** MapLibre đọc `window` khi import, nên chỉ tải trên trình duyệt */
const OsmLocationPicker = dynamic(() => import("./osm-location-picker"), {
  ssr: false,
  loading: () => (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-14 w-full" />
      <Skeleton className="h-80 w-full rounded-xl" />
    </div>
  ),
});

function toNumber(value: string): number | null {
  const parsed = Number.parseFloat(value.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Bước vị trí (H1): tìm địa chỉ và kéo ghim trên bản đồ OpenStreetMap; bản đồ hỏng thì nhập địa chỉ và
 * tọa độ bằng tay. Khách chỉ thấy vị trí gần đúng cho tới khi đặt phòng thành công (G3).
 */
export function LocationStep({ listing }: { listing: ListingDetail }) {
  const t = useTranslations("Wizard.location");
  const initial = listing.location;
  const [address, setAddress] = useState<AddressFields>({
    addressLine: initial?.addressLine ?? "",
    ward: initial?.ward ?? "",
    district: initial?.district ?? "",
    province: initial?.province ?? "",
    countryCode: initial?.countryCode ?? "VN",
    postalCode: initial?.postalCode ?? null,
  });
  const [osmPlaceId, setOsmPlaceId] = useState(initial?.osmPlaceId ?? null);
  const [latitude, setLatitude] = useState(initial ? String(initial.latitude) : "");
  const [longitude, setLongitude] = useState(initial ? String(initial.longitude) : "");
  /** Không tải được bản đồ: ẩn bản đồ, nhập tay */
  const [mapsUnavailable, setMapsUnavailable] = useState(false);
  /** Không tìm / tra được địa chỉ: vẫn giữ bản đồ nhưng cho sửa tọa độ bằng tay */
  const [searchFailed, setSearchFailed] = useState(false);
  const coordinatesReadOnly = !mapsUnavailable && !searchFailed;
  const onUnavailable = useCallback(() => setMapsUnavailable(true), []);
  const onSearchFailed = useCallback(() => setSearchFailed(true), []);
  const form = useStepSave(listing.id, "location", listingLocationSchema);
  const lat = toNumber(latitude);
  const lng = toNumber(longitude);

  function onPick({ position, osmPlaceId: placeId, addressLine, found }: PickedLocation) {
    setLatitude(position.lat.toFixed(7));
    setLongitude(position.lng.toFixed(7));
    if (placeId !== undefined) {
      setOsmPlaceId(placeId);
    }
    if (addressLine || found !== undefined) {
      setAddress((current) => applyFoundAddress(current, found ?? null, addressLine));
    }
  }

  function field(name: keyof Omit<AddressFields, "countryCode" | "postalCode">) {
    return {
      name,
      value: address[name],
      onChange: (event: { target: { value: string } }) => {
        setAddress((current) => ({ ...current, [name]: event.target.value }));
      },
      error: form.fieldErrors[name],
    };
  }

  return (
    <StepForm
      listing={listing}
      step="location"
      title={t("title")}
      description={t("description")}
      onSave={() =>
        form.run({
          ...address,
          osmPlaceId,
          formattedAddress: joinAddress(address),
          latitude: lat as number,
          longitude: lng as number,
        })
      }
      pending={form.pending}
      error={form.error}
    >
      {!mapsUnavailable ? (
        <OsmLocationPicker
          position={lat !== null && lng !== null ? { lat, lng } : null}
          onPick={onPick}
          onUnavailable={onUnavailable}
          onSearchFailed={onSearchFailed}
        />
      ) : (
        <Alert>
          <InfoIcon />
          <AlertDescription>{t("mapsUnavailable")}</AlertDescription>
        </Alert>
      )}

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">{t("address")}</h2>
        <TextField label={t("addressLine")} placeholder={t("addressLinePlaceholder")} {...field("addressLine")} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label={t("ward")} {...field("ward")} />
          <TextField label={t("district")} description={t("districtHint")} {...field("district")} />
        </div>
        <TextField label={t("province")} {...field("province")} />
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">{t("coordinates")}</h2>
          <p className="text-sm text-muted-foreground">{t("privacy")}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            name="latitude"
            label={t("latitude")}
            inputMode="decimal"
            value={latitude}
            readOnly={coordinatesReadOnly}
            onChange={(event) => setLatitude(event.target.value)}
            error={form.fieldErrors.latitude}
          />
          <TextField
            name="longitude"
            label={t("longitude")}
            inputMode="decimal"
            value={longitude}
            readOnly={coordinatesReadOnly}
            onChange={(event) => setLongitude(event.target.value)}
            error={form.fieldErrors.longitude}
          />
        </div>
      </section>
    </StepForm>
  );
}
