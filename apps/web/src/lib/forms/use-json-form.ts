"use client";

import { useState } from "react";
import type { z } from "zod";
import { ApiError } from "@/lib/api/client";
import type { FieldErrors } from "./use-api-form";

function toFieldErrors(issues: readonly { path: string; message: string }[]): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of issues) {
    errors[issue.path] ??= issue.message;
  }
  return errors;
}

/**
 * Như useApiForm nhưng dữ liệu lấy từ state của component (object, mảng, số...) thay vì FormData.
 * Dùng cho các form phức tạp như các bước của wizard. Lỗi trường có key dạng "rooms.0.beds".
 */
export function useJsonForm<S extends z.ZodType>(
  schema: S,
  submit: (data: z.output<S>) => Promise<unknown>,
) {
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<unknown>(null);
  const [pending, setPending] = useState(false);

  /** true nếu gửi thành công */
  async function run(data: z.input<S>): Promise<boolean> {
    if (pending) {
      return false;
    }
    setError(null);
    const parsed = schema.safeParse(data);
    if (!parsed.success) {
      setFieldErrors(
        toFieldErrors(parsed.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message }))),
      );
      return false;
    }
    setFieldErrors({});
    setPending(true);
    try {
      await submit(parsed.data);
      return true;
    } catch (caught) {
      if (caught instanceof ApiError && caught.issues?.length) {
        setFieldErrors(toFieldErrors(caught.issues));
      } else {
        setError(caught);
      }
      return false;
    } finally {
      setPending(false);
    }
  }

  /** Bỏ mọi lỗi đang hiện (vd mở lại hộp thoại) */
  function reset() {
    setFieldErrors({});
    setError(null);
  }

  return { run, fieldErrors, error, setError, pending, reset };
}
