import { z } from 'zod';
import type { ListingStatus } from './listings.js';
import { paginationQuerySchema } from './pagination.js';
import type { AdminAuditEntry, UserRole, UserStatus } from './users.js';
import { ValidationMessage as M } from './validation.js';

/*
 * Báo cáo vi phạm (C7) và hàng đợi xử lý của admin (A7).
 * Người dùng báo cáo listing, người dùng khác, đánh giá hoặc tin nhắn, kèm lý do.
 * Admin xử lý bằng một trong ba cách: bỏ qua, ẩn nội dung, khóa user. Xử lý một báo cáo là đóng
 * mọi báo cáo đang mở của cùng đối tượng.
 */

export const REPORT_TARGET_TYPES = ['LISTING', 'USER', 'REVIEW', 'MESSAGE'] as const;
export type ReportTargetType = (typeof REPORT_TARGET_TYPES)[number];

export const REPORT_REASONS = [
  'SPAM',
  'SCAM',
  'INAPPROPRIATE_CONTENT',
  'INACCURATE_LISTING',
  'HARASSMENT',
  'SAFETY_CONCERN',
  'OTHER',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** Lý do chọn được theo loại đối tượng, theo thứ tự hiển thị; OTHER luôn ở cuối */
export const REPORT_REASONS_BY_TARGET = {
  LISTING: ['INACCURATE_LISTING', 'SCAM', 'INAPPROPRIATE_CONTENT', 'SAFETY_CONCERN', 'SPAM', 'OTHER'],
  USER: ['SCAM', 'HARASSMENT', 'SAFETY_CONCERN', 'SPAM', 'OTHER'],
  REVIEW: ['INAPPROPRIATE_CONTENT', 'HARASSMENT', 'SPAM', 'OTHER'],
  MESSAGE: ['HARASSMENT', 'SCAM', 'INAPPROPRIATE_CONTENT', 'SPAM', 'OTHER'],
} as const satisfies Record<ReportTargetType, readonly ReportReason[]>;

export const REPORT_STATUSES = ['OPEN', 'DISMISSED', 'ACTIONED'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

/** Cách xử lý của báo cáo ACTIONED */
export const REPORT_ACTIONS = ['CONTENT_HIDDEN', 'USER_SUSPENDED'] as const;
export type ReportAction = (typeof REPORT_ACTIONS)[number];

export const REPORT_DETAILS_MAX_LENGTH = 1000;

/** Đối tượng nào có thể "ẩn nội dung": user thì không (chỉ khóa được) */
export function reportCanHideContent(type: ReportTargetType): boolean {
  return type !== 'USER';
}

export const createReportSchema = z
  .object({
    targetType: z.enum(REPORT_TARGET_TYPES),
    targetId: z.uuid(),
    reason: z.enum(REPORT_REASONS, { error: M.required }),
    /** Chuỗi rỗng nghĩa là không ghi thêm */
    details: z.string().trim().max(REPORT_DETAILS_MAX_LENGTH, { error: M.tooLong }).default(''),
  })
  .refine(
    (data) => (REPORT_REASONS_BY_TARGET[data.targetType] as readonly ReportReason[]).includes(data.reason),
    { path: ['reason'], error: M.required },
  )
  .refine((data) => data.reason !== 'OTHER' || data.details.length > 0, {
    path: ['details'],
    error: M.required,
  });
export type CreateReportInput = z.infer<typeof createReportSchema>;

export interface CreatedReport {
  id: string;
}

// Admin (A7)

export const adminReportsQuerySchema = paginationQuerySchema.extend({
  /** Mặc định: hàng đợi báo cáo đang mở, báo cáo cũ nhất trước */
  status: z.enum(REPORT_STATUSES).default('OPEN'),
  targetType: z.enum(REPORT_TARGET_TYPES).optional(),
});
export type AdminReportsQuery = z.infer<typeof adminReportsQuerySchema>;

/** Ẩn nội dung hoặc khóa user: lý do được gửi cho người bị xử lý */
export const reportActionSchema = z.object({
  reason: z.string().trim().min(1, { error: M.required }).max(1000, { error: M.tooLong }),
});
export type ReportActionInput = z.infer<typeof reportActionSchema>;

export interface ReportUserDto {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  role: UserRole;
  status: UserStatus;
}

export interface AdminReportListItem {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  details: string | null;
  status: ReportStatus;
  action: ReportAction | null;
  reporter: ReportUserDto;
  /** Tên ngắn của đối tượng (tiêu đề listing, tên user, đoạn đầu đánh giá/tin nhắn); null khi đối tượng không còn */
  targetLabel: string | null;
  /** Số báo cáo đang mở cho cùng đối tượng (gồm báo cáo này nếu đang mở) */
  openReportsOnTarget: number;
  createdAt: string;
  resolvedAt: string | null;
}

/** Nội dung bị báo cáo như admin thấy; null khi đối tượng đã bị xóa */
export type ReportTargetPreview =
  | {
      type: 'LISTING';
      listing: { id: string; title: string | null; status: ListingStatus; coverUrl: string | null } | null;
    }
  | { type: 'USER'; user: ReportUserDto | null }
  | {
      type: 'REVIEW';
      review: {
        id: string;
        overallRating: number;
        comment: string;
        publishedAt: string | null;
        hiddenAt: string | null;
        listing: { id: string; title: string | null };
        author: ReportUserDto;
      } | null;
    }
  | {
      type: 'MESSAGE';
      message: {
        id: string;
        body: string;
        createdAt: string;
        hiddenAt: string | null;
        listing: { id: string; title: string | null };
        sender: ReportUserDto | null;
      } | null;
    };

export interface AdminReportDetail extends AdminReportListItem {
  resolutionNote: string | null;
  resolver: { id: string; firstName: string; lastName: string } | null;
  target: ReportTargetPreview;
  /** Người chịu trách nhiệm về nội dung: host của listing, tác giả đánh giá, người gửi tin, hoặc chính user */
  owner: ReportUserDto | null;
  /** Các báo cáo khác cho cùng đối tượng, mới nhất trước */
  otherReports: {
    id: string;
    reason: ReportReason;
    details: string | null;
    status: ReportStatus;
    createdAt: string;
    reporter: { id: string; firstName: string; lastName: string };
  }[];
  history: AdminAuditEntry[];
}
