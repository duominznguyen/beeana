"use client";

import {
  AVATAR_MAX_BYTES,
  IDENTITY_MIN_AGE,
  LISTING_DISCOUNT_MAX_PERCENT,
  LISTING_PRICE_MAX,
  LISTING_PRICE_MIN,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "@beeana/shared";
import { useMessages, useTranslations } from "next-intl";
import { errorMessageKey } from "@/lib/api/error-message";
import type messages from "../../../messages/vi.json";

type ValidationKey = keyof (typeof messages)["Validation"];

/** Giá trị cho các chỗ {…} trong namespace "Validation", lấy từ hằng số dùng chung với API */
export const VALIDATION_VALUES = {
  passwordMin: PASSWORD_MIN_LENGTH,
  passwordMax: PASSWORD_MAX_LENGTH,
  avatarMaxMb: AVATAR_MAX_BYTES / 1024 / 1024,
  priceMin: LISTING_PRICE_MIN,
  priceMax: LISTING_PRICE_MAX,
  discountMax: LISTING_DISCOUNT_MAX_PERCENT,
  minAge: IDENTITY_MIN_AGE,
};

/** Dịch key lỗi validation (message của schema dùng chung). Key lạ thì dùng thông báo chung. */
export function useValidationMessage() {
  const t = useTranslations("Validation");
  const known = useMessages().Validation;
  return (key: string | undefined): string | undefined => {
    if (key === undefined) {
      return undefined;
    }
    return t(key in known ? (key as ValidationKey) : "invalid", VALIDATION_VALUES);
  };
}

/** Dịch lỗi bất kỳ (thường là ApiError) sang câu thông báo, theo mã lỗi */
export function useErrorMessage() {
  const t = useTranslations("Errors");
  const known = useMessages().Errors;
  return (error: unknown) => t(errorMessageKey(error, known));
}
