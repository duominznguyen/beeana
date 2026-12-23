import { Policy } from '@nestjs/authorization';
import type { AuthUser } from '../auth/auth-user.js';

const isAdmin = (user: AuthUser | null) => user?.role === 'ADMIN';

/** Quyền của khu vực quản trị. Khách (null) và user thường đều bị từ chối. */
@Policy()
export class AdminPolicy {
  /** Trang tổng quan */
  viewDashboard(user: AuthUser | null) {
    return isAdmin(user);
  }

  /** Quản lý user (A2) */
  manageUsers(user: AuthUser | null) {
    return isAdmin(user);
  }

  /** Duyệt, từ chối, ẩn listing (A3) */
  moderateListings(user: AuthUser | null) {
    return isAdmin(user);
  }

  /** Duyệt hồ sơ xác minh danh tính, xem ảnh giấy tờ (A8) */
  reviewIdentity(user: AuthUser | null) {
    return isAdmin(user);
  }

  /** Tra cứu booking và giao dịch (A5) */
  manageBookings(user: AuthUser | null) {
    return isAdmin(user);
  }

  /** Thêm, sửa, ẩn tiện nghi (A4) */
  manageAmenities(user: AuthUser | null) {
    return isAdmin(user);
  }

  /** Sửa cấu hình hệ thống (A6) */
  manageSettings(user: AuthUser | null) {
    return isAdmin(user);
  }

  /** Xử lý báo cáo vi phạm (A7) */
  manageReports(user: AuthUser | null) {
    return isAdmin(user);
  }

  /** Xem nhật ký thao tác */
  viewAuditLog(user: AuthUser | null) {
    return isAdmin(user);
  }
}
