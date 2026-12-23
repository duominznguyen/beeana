"use client";

import { CircleIcon } from "lucide-react";
import { DynamicIcon, type IconName } from "lucide-react/dynamic";

/**
 * Icon lucide của một tiện nghi theo tên admin đặt (A4). Tên không có trong bộ icon (dữ liệu cũ, gõ sai)
 * thì hiện một chấm tròn thay vì để trống.
 */
export function AmenityIcon({ name, className }: { name: string; className?: string }) {
  return (
    <DynamicIcon
      name={name as IconName}
      className={className}
      aria-hidden="true"
      fallback={() => <CircleIcon className={className} aria-hidden="true" />}
    />
  );
}
