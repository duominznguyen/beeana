import { z } from 'zod';
import { nameField } from './auth.js';
import {
  IMAGE_CONTENT_TYPES,
  imageUploadRequestSchema,
  type ImageUploadRequest,
  type ImageUploadTicket,
} from './images.js';
import type { HostResponseStats } from './hosting.js';
import { ValidationMessage as M } from './validation.js';
import { paginationQuerySchema } from './pagination.js';

export const UserRole = {
  USER: 'USER',
  ADMIN: 'ADMIN',
} as const;
export type UserRole = (typeof UserRole)[keyof typeof UserRole];

export const UserStatus = {
  ACTIVE: 'ACTIVE',
  SUSPENDED: 'SUSPENDED',
} as const;
export type UserStatus = (typeof UserStatus)[keyof typeof UserStatus];

export const BIO_MAX_LENGTH = 500;

/** Người dùng đang đăng nhập (GET /me) */
export interface CurrentUser {
  id: string;
  email: string;
  emailVerified: boolean;
  firstName: string;
  lastName: string;
  bio: string | null;
  avatarUrl: string | null;
  role: UserRole;
  identityVerified: boolean;
  isSuperhost: boolean;
  /** Có mật khẩu hay chỉ đăng nhập bằng Google */
  hasPassword: boolean;
  googleLinked: boolean;
  createdAt: string;
}

/** Hồ sơ công khai (C2): chỉ hiện tên, không hiện họ và email */
export interface PublicProfile {
  id: string;
  firstName: string;
  bio: string | null;
  avatarUrl: string | null;
  identityVerified: boolean;
  isSuperhost: boolean;
  joinedAt: string;
}

/** Số liệu làm host trên trang hồ sơ: điểm và số đánh giá từ khách, phản hồi 30 ngày gần nhất */
export interface HostingSummary extends HostResponseStats {
  listingCount: number;
  ratingAvg: number | null;
  reviewCount: number;
}

/** Trang hồ sơ công khai (GET /users/:id) */
export interface UserProfile extends PublicProfile {
  /** null nếu người này chưa từng làm host (không có chỗ ở công khai, chưa được khách đánh giá) */
  hosting: HostingSummary | null;
  /** Số đánh giá host viết về người này khi làm khách */
  guestReviewCount: number;
}

export const updateProfileSchema = z.object({
  firstName: nameField,
  lastName: nameField,
  /** Chuỗi rỗng nghĩa là xóa phần giới thiệu */
  bio: z.string().trim().max(BIO_MAX_LENGTH, { error: M.tooLong }),
});
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

// Avatar: trình duyệt xin URL ký sẵn, PUT ảnh thẳng lên MinIO, rồi báo key lại cho API.
export const AVATAR_CONTENT_TYPES = IMAGE_CONTENT_TYPES;
export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;

export const avatarUploadRequestSchema = imageUploadRequestSchema(AVATAR_MAX_BYTES);
export type AvatarUploadRequest = ImageUploadRequest;
export type AvatarUploadTicket = ImageUploadTicket;

export const avatarConfirmSchema = z.object({ key: z.string().min(1).max(256) });
export type AvatarConfirmInput = z.infer<typeof avatarConfirmSchema>;

// Admin: quản lý user (A2)

export const adminUsersQuerySchema = paginationQuerySchema.extend({
  /** Tìm theo email, họ hoặc tên */
  q: z.string().trim().max(100).optional(),
  role: z.enum([UserRole.USER, UserRole.ADMIN]).optional(),
  status: z.enum([UserStatus.ACTIVE, UserStatus.SUSPENDED]).optional(),
});
export type AdminUsersQuery = z.infer<typeof adminUsersQuerySchema>;

export interface AdminUserListItem {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  role: UserRole;
  status: UserStatus;
  emailVerified: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface AdminAuditEntry {
  id: string;
  action: string;
  actor: { id: string; firstName: string; lastName: string } | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface AdminUserDetail extends AdminUserListItem {
  bio: string | null;
  identityVerified: boolean;
  isSuperhost: boolean;
  hasPassword: boolean;
  googleLinked: boolean;
  activeSessions: number;
  /** Lịch sử thao tác của admin trên user này, mới nhất trước */
  history: AdminAuditEntry[];
}

export const suspendUserSchema = z.object({
  reason: z.string().trim().min(1, { error: M.required }).max(500, { error: M.tooLong }),
});
export type SuspendUserInput = z.infer<typeof suspendUserSchema>;
