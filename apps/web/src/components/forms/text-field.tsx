"use client";

import { useId, type ComponentProps, type ReactNode } from "react";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useValidationMessage } from "@/lib/forms/messages";

interface FieldShellProps {
  label: ReactNode;
  /** Key dịch của lỗi (namespace "Validation") */
  error?: string;
  description?: ReactNode;
  /** Nội dung bên phải nhãn, vd link "Quên mật khẩu?" */
  labelAside?: ReactNode;
}

type TextFieldProps = FieldShellProps & ComponentProps<"input"> & { name: string };

/** Ô nhập một dòng kèm nhãn, mô tả và lỗi */
export function TextField({ label, error, description, labelAside, id, ...props }: TextFieldProps) {
  const fallbackId = useId();
  const inputId = id ?? fallbackId;
  const message = useValidationMessage()(error);

  return (
    <Field data-invalid={message ? true : undefined}>
      <div className="flex items-center justify-between gap-2">
        <FieldLabel htmlFor={inputId}>{label}</FieldLabel>
        {labelAside}
      </div>
      <Input
        id={inputId}
        aria-invalid={message ? true : undefined}
        aria-describedby={message ? `${inputId}-error` : undefined}
        {...props}
      />
      {description && <FieldDescription>{description}</FieldDescription>}
      {message && <FieldError id={`${inputId}-error`}>{message}</FieldError>}
    </Field>
  );
}

type TextAreaFieldProps = FieldShellProps & ComponentProps<"textarea"> & { name: string };

/** Ô nhập nhiều dòng kèm nhãn, mô tả và lỗi */
export function TextAreaField({ label, error, description, id, ...props }: TextAreaFieldProps) {
  const fallbackId = useId();
  const inputId = id ?? fallbackId;
  const message = useValidationMessage()(error);

  return (
    <Field data-invalid={message ? true : undefined}>
      <FieldLabel htmlFor={inputId}>{label}</FieldLabel>
      <Textarea
        id={inputId}
        aria-invalid={message ? true : undefined}
        aria-describedby={message ? `${inputId}-error` : undefined}
        {...props}
      />
      {description && <FieldDescription>{description}</FieldDescription>}
      {message && <FieldError id={`${inputId}-error`}>{message}</FieldError>}
    </Field>
  );
}
