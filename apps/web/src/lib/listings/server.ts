import "server-only";
import type { AmenityGroupDto, HostOverview, ListingDetail, PublicSettings } from "@beeana/shared";
import { notFound } from "next/navigation";
import { ApiError } from "@/lib/api/client";
import { serverApiFetch } from "@/lib/api/server";

/** Gọi API; id sai định dạng hoặc không tìm thấy (kể cả listing của người khác) thì hiện trang 404 */
export async function fetchOrNotFound<T>(path: string): Promise<T> {
  try {
    return await serverApiFetch<T>(path);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 400 || error.status === 404)) {
      notFound();
    }
    throw error;
  }
}

export function getHostListing(id: string) {
  return fetchOrNotFound<ListingDetail>(`/host/listings/${encodeURIComponent(id)}`);
}

export function getHostOverview() {
  return serverApiFetch<HostOverview>("/host/overview");
}

export function getAmenityGroups() {
  return serverApiFetch<AmenityGroupDto[]>("/amenities");
}

/** Cấu hình hiện hành hiển thị cho người dùng: quy tắc hủy, hạn trả lời yêu cầu (A6) */
export function getPublicSettings() {
  return serverApiFetch<PublicSettings>("/settings/public");
}
