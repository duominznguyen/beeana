"use client";

import { ErrorCode, type ImageUploadTicket } from "@beeana/shared";
import { ApiError, apiFetch } from "@/lib/api/client";

/**
 * Upload một ảnh theo luồng C5: xin URL ký sẵn ở `requestPath` → PUT ảnh thẳng lên kho file.
 * Trả về key để báo lại cho API. `extra` được gửi kèm khi xin URL (vd loại ảnh giấy tờ).
 */
export async function uploadImage(
  requestPath: string,
  file: Blob,
  extra: Record<string, unknown> = {},
): Promise<string> {
  const ticket = await apiFetch<ImageUploadTicket>(requestPath, {
    method: "POST",
    json: { contentType: file.type, size: file.size, ...extra },
  });
  let res: Response;
  try {
    res = await fetch(ticket.url, { method: ticket.method, headers: ticket.headers, body: file });
  } catch (cause) {
    throw new ApiError(0, ErrorCode.NETWORK_ERROR, "Upload to storage failed", undefined, { cause });
  }
  if (!res.ok) {
    throw new ApiError(res.status, ErrorCode.UPLOAD_INVALID, "Upload to storage failed");
  }
  return ticket.key;
}

/** Kích thước ảnh (px), để trang chi tiết dựng khung trước khi ảnh tải xong. Không đọc được thì bỏ qua. */
export async function readImageSize(file: Blob): Promise<{ width: number; height: number } | undefined> {
  try {
    const bitmap = await createImageBitmap(file);
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  } catch {
    return undefined;
  }
}
