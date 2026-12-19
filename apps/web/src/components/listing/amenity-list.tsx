"use client";

import type { AmenityGroupDto } from "@beeana/shared";
import { CheckIcon } from "lucide-react";
import { DynamicIcon, type IconName } from "lucide-react/dynamic";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { localized } from "@/lib/listings/localized";

/** Số tiện nghi hiện sẵn trên trang, phần còn lại trong dialog */
const PREVIEW_COUNT = 10;

function AmenityItem({ icon, name }: { icon: string | null; name: string }) {
  return (
    <li className="flex items-center gap-3 py-1.5">
      {icon ? (
        <DynamicIcon name={icon as IconName} className="size-5 shrink-0" aria-hidden="true" />
      ) : (
        <CheckIcon className="size-5 shrink-0" aria-hidden="true" />
      )}
      {name}
    </li>
  );
}

/** Tiện nghi của chỗ ở: vài tiện nghi đầu và dialog liệt kê đủ theo nhóm */
export function AmenityList({ groups }: { groups: AmenityGroupDto[] }) {
  const t = useTranslations("ListingPage");
  const locale = useLocale();
  const all = groups.flatMap((group) => group.amenities);

  if (all.length === 0) {
    return <p className="text-muted-foreground">{t("noAmenities")}</p>;
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="grid gap-x-8 sm:grid-cols-2">
        {all.slice(0, PREVIEW_COUNT).map((amenity) => (
          <AmenityItem key={amenity.key} icon={amenity.icon} name={localized(amenity.name, locale)} />
        ))}
      </ul>
      {all.length > PREVIEW_COUNT && (
        <Dialog>
          <DialogTrigger render={<Button variant="outline" size="lg" className="self-start px-4" />}>
            {t("showAllAmenities", { count: all.length })}
          </DialogTrigger>
          <DialogContent className="flex max-h-[85dvh] flex-col gap-0 p-0 sm:max-w-lg">
            <DialogHeader className="border-b px-6 py-4">
              <DialogTitle>{t("amenitiesTitle")}</DialogTitle>
              <DialogDescription>{t("amenitiesCount", { count: all.length })}</DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-6 overflow-y-auto px-6 py-4">
              {groups.map((group) => (
                <section key={group.key} className="flex flex-col gap-1">
                  <h3 className="font-semibold">{localized(group.name, locale)}</h3>
                  <ul className="divide-y">
                    {group.amenities.map((amenity) => (
                      <AmenityItem key={amenity.key} icon={amenity.icon} name={localized(amenity.name, locale)} />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
