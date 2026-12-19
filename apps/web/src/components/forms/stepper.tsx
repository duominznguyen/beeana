"use client";

import { MinusIcon, PlusIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

interface StepperProps {
  label: ReactNode;
  description?: ReactNode;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  /** Cách hiển thị giá trị, mặc định là chính con số */
  format?: (value: number) => ReactNode;
}

/** Chọn một số nhỏ bằng nút trừ/cộng (số khách, phòng tắm, giường...) */
export function Stepper({ label, description, value, min, max, step = 1, onChange, format }: StepperProps) {
  const t = useTranslations("Common");
  const id = useId();
  const clamp = (next: number) => Math.min(max, Math.max(min, Math.round(next / step) * step));

  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <div className="flex flex-col">
        <span id={id} className="font-medium">
          {label}
        </span>
        {description && <span className="text-sm text-muted-foreground">{description}</span>}
      </div>
      <div role="group" aria-labelledby={id} className="flex items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="rounded-full"
          disabled={value <= min}
          onClick={() => onChange(clamp(value - step))}
          aria-label={t("decrease")}
        >
          <MinusIcon aria-hidden="true" />
        </Button>
        <output aria-live="polite" className="min-w-8 text-center tabular-nums">
          {format ? format(value) : value}
        </output>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="rounded-full"
          disabled={value >= max}
          onClick={() => onChange(clamp(value + step))}
          aria-label={t("increase")}
        >
          <PlusIcon aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
