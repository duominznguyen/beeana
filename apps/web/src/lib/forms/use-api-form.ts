"use client";

import type { ValidationIssue } from "@beeana/shared";
import { useState, type FormEvent } from "react";
import type { z } from "zod";
import { ApiError } from "@/lib/api/client";

/** Lỗi theo tên trường; giá trị là key dịch trong namespace "Validation" */
export type FieldErrors = Partial<Record<string, string>>;

function toFieldErrors(issues: readonly ValidationIssue[]): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of issues) {
    errors[issue.path] ??= issue.message;
  }
  return errors;
}

/**
 * Form gửi lên API: kiểm tra bằng schema dùng chung trước khi gửi, rồi hiện lỗi từng trường
 * (từ schema hoặc từ API) và lỗi chung (`error`, dịch bằng useErrorMessage).
 * `submit` trả về hardNavigate(...) thì form giữ trạng thái chờ cho tới khi trang chuyển.
 */
export function useApiForm<S extends z.ZodType>(
  schema: S,
  submit: (data: z.output<S>) => Promise<unknown>,
) {
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<unknown>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) {
      return;
    }

    const parsed = schema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    setError(null);
    if (!parsed.success) {
      setFieldErrors(
        toFieldErrors(
          parsed.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })),
        ),
      );
      return;
    }

    setFieldErrors({});
    setPending(true);
    try {
      await submit(parsed.data);
    } catch (caught) {
      if (caught instanceof ApiError && caught.issues?.length) {
        setFieldErrors(toFieldErrors(caught.issues));
      } else {
        setError(caught);
      }
    } finally {
      setPending(false);
    }
  }

  return { onSubmit, fieldErrors, error, setError, pending };
}
