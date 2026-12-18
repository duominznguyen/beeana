import { Injectable } from '@nestjs/common';
import type { Mailable } from '@nestjs/mail';

/**
 * Email thông báo dạng chung: tiêu đề, các đoạn văn, một nút hành động tùy chọn.
 * Đủ cho phần lớn email của hệ thống (xác minh email, đặt lại mật khẩu, thông báo booking...);
 * mỗi loại email chỉ cần dựng nội dung rồi gửi qua mail class này.
 */
export interface NoticeMailData {
  subject: string;
  heading: string;
  paragraphs: string[];
  action?: { label: string; url: string };
  /** Dòng chữ nhỏ cuối email, vd "Link hết hạn sau 24 giờ." */
  footnote?: string;
}

@Injectable()
export class NoticeMail implements Mailable<NoticeMailData> {
  render({ subject, ...context }: NoticeMailData) {
    return { subject, template: 'notice', context };
  }
}
