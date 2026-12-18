import { z } from 'zod';
import { ValidationMessage as M } from './validation.js';

/*
 * Upload ảnh (C5): trình duyệt xin URL ký sẵn, PUT ảnh thẳng lên kho file, rồi báo key lại cho API.
 * Chữ ký khóa cứng Content-Type và kích thước, nên không upload được file khác với file đã khai báo.
 */

export const IMAGE_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type ImageContentType = (typeof IMAGE_CONTENT_TYPES)[number];

/** Đuôi file theo Content-Type, dùng khi đặt tên object */
export const IMAGE_EXTENSIONS: Record<ImageContentType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

/** Body xin URL upload một ảnh tối đa `maxBytes` */
export function imageUploadRequestSchema(maxBytes: number) {
  return z.object({
    contentType: z.enum(IMAGE_CONTENT_TYPES, { error: M.imageTypeInvalid }),
    size: z.number().int().positive().max(maxBytes, { error: M.imageTooLarge }),
  });
}
export type ImageUploadRequest = z.infer<ReturnType<typeof imageUploadRequestSchema>>;

/** URL ký sẵn để PUT ảnh lên */
export interface ImageUploadTicket {
  /** Gửi lại ở bước xác nhận */
  key: string;
  url: string;
  method: 'PUT';
  headers: Record<string, string>;
  expiresAt: string;
}
