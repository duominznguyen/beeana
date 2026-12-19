"use client";

import {
  BED_TYPES,
  LISTING_MAX_BATHROOMS,
  LISTING_MAX_BEDS_PER_TYPE,
  LISTING_MAX_GUESTS,
  LISTING_MAX_ROOMS,
  SPACE_TYPES,
  listingCapacitySchema,
  type BedType,
  type ListingDetail,
  type SpaceType,
} from "@beeana/shared";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useValidationMessage } from "@/lib/forms/messages";
import { Stepper } from "@/components/forms/stepper";
import { FieldMessage, StepForm } from "./step-form";
import { useStepSave } from "./use-step-save";

interface RoomState {
  key: number;
  type: SpaceType;
  name: string;
  beds: Record<BedType, number>;
}

const noBeds = () => Object.fromEntries(BED_TYPES.map((type) => [type, 0])) as Record<BedType, number>;

let nextKey = 0;

function toRoomState(room: ListingDetail["rooms"][number]): RoomState {
  const beds = noBeds();
  for (const bed of room.beds) {
    beds[bed.type] = bed.quantity;
  }
  return { key: nextKey++, type: room.type, name: room.name ?? "", beds };
}

export function CapacityStep({ listing }: { listing: ListingDetail }) {
  const t = useTranslations("Wizard.capacity");
  const tl = useTranslations("Listing");
  const message = useValidationMessage();
  const [maxGuests, setMaxGuests] = useState(listing.maxGuests);
  const [bathrooms, setBathrooms] = useState(listing.bathrooms);
  const [rooms, setRooms] = useState<RoomState[]>(() =>
    listing.rooms.length > 0
      ? listing.rooms.map(toRoomState)
      : [{ key: nextKey++, type: "BEDROOM", name: "", beds: { ...noBeds(), DOUBLE: 1 } }],
  );
  const form = useStepSave(listing.id, "capacity", listingCapacitySchema);
  const spaceItems = SPACE_TYPES.map((value) => ({ value, label: tl(`spaceType.${value}`) }));

  function updateRoom(key: number, change: Partial<RoomState>) {
    setRooms((current) => current.map((room) => (room.key === key ? { ...room, ...change } : room)));
  }

  return (
    <StepForm
      listing={listing}
      step="capacity"
      title={t("title")}
      description={t("description")}
      onSave={() =>
        form.run({
          maxGuests,
          bathrooms,
          rooms: rooms.map((room) => ({
            type: room.type,
            name: room.name,
            beds: BED_TYPES.filter((type) => room.beds[type] > 0).map((type) => ({
              type,
              quantity: room.beds[type],
            })),
          })),
        })
      }
      pending={form.pending}
      error={form.error}
    >
      <section className="flex flex-col divide-y">
        <Stepper label={t("guests")} value={maxGuests} min={1} max={LISTING_MAX_GUESTS} onChange={setMaxGuests} />
        <Stepper
          label={t("bathrooms")}
          description={t("bathroomsHint")}
          value={bathrooms}
          min={0}
          max={LISTING_MAX_BATHROOMS}
          step={0.5}
          onChange={setBathrooms}
        />
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">{t("sleeping")}</h2>
          <p className="text-sm text-muted-foreground">{t("sleepingHint")}</p>
        </div>
        <FieldMessage message={message(form.fieldErrors.rooms)} />
        {rooms.map((room, index) => (
          <div key={room.key} className="flex flex-col gap-4 rounded-xl border p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex flex-col gap-1.5">
                <Label id={`room-${room.key}-type`}>{t("spaceType")}</Label>
                <Select
                  items={spaceItems}
                  value={room.type}
                  onValueChange={(value) => value && updateRoom(room.key, { type: value as SpaceType })}
                >
                  <SelectTrigger className="w-full sm:w-44" aria-labelledby={`room-${room.key}-type`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {spaceItems.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-1 flex-col gap-1.5">
                <Label htmlFor={`room-${room.key}-name`}>{t("roomName")}</Label>
                <Input
                  id={`room-${room.key}-name`}
                  value={room.name}
                  maxLength={50}
                  placeholder={t("roomNamePlaceholder", { number: index + 1 })}
                  onChange={(event) => updateRoom(room.key, { name: event.target.value })}
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={rooms.length === 1}
                onClick={() => setRooms((current) => current.filter((item) => item.key !== room.key))}
                aria-label={t("removeRoom")}
              >
                <Trash2Icon aria-hidden="true" />
              </Button>
            </div>
            <Separator />
            <div className="grid gap-x-6 sm:grid-cols-2">
              {BED_TYPES.map((type) => (
                <Stepper
                  key={type}
                  label={tl(`bedType.${type}`)}
                  value={room.beds[type]}
                  min={0}
                  max={LISTING_MAX_BEDS_PER_TYPE}
                  onChange={(value) => updateRoom(room.key, { beds: { ...room.beds, [type]: value } })}
                />
              ))}
            </div>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          className="w-fit"
          disabled={rooms.length >= LISTING_MAX_ROOMS}
          onClick={() =>
            setRooms((current) => [...current, { key: nextKey++, type: "BEDROOM", name: "", beds: noBeds() }])
          }
        >
          <PlusIcon data-icon="inline-start" aria-hidden="true" />
          {t("addRoom")}
        </Button>
      </section>
    </StepForm>
  );
}
