import { Injectable } from '@nestjs/common';
import type { Mailable } from '@nestjs/mail';

/*
 * Email của luồng tài khoản. Cả hai dùng template "notice" chung (mail/templates);
 * tách thành class riêng để code và test phân biệt được từng loại email.
 */

export interface AccountLinkMailData {
  firstName: string;
  email: string;
  url: string;
}

@Injectable()
export class VerifyEmailMail implements Mailable<AccountLinkMailData> {
  render({ firstName, email, url }: AccountLinkMailData) {
    return {
      subject: 'Xác minh email của bạn trên Beeana',
      template: 'notice',
      context: {
        heading: 'Xác minh email',
        paragraphs: [
          `Chào ${firstName},`,
          `Bấm nút bên dưới để xác nhận ${email} là email của bạn trên Beeana. Sau khi xác minh, bạn có thể đặt phòng và đăng chỗ ở cho thuê.`,
        ],
        action: { label: 'Xác minh email', url },
        footnote:
          'Link có hiệu lực trong 24 giờ. Nếu bạn không đăng ký tài khoản Beeana, hãy bỏ qua email này.',
      },
    };
  }
}

@Injectable()
export class PasswordResetMail implements Mailable<AccountLinkMailData> {
  render({ firstName, url }: AccountLinkMailData) {
    return {
      subject: 'Đặt lại mật khẩu Beeana',
      template: 'notice',
      context: {
        heading: 'Đặt lại mật khẩu',
        paragraphs: [
          `Chào ${firstName},`,
          'Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản Beeana của bạn. Bấm nút bên dưới để chọn mật khẩu mới.',
        ],
        action: { label: 'Đặt mật khẩu mới', url },
        footnote:
          'Link chỉ dùng được một lần, trong 1 giờ. Nếu bạn không yêu cầu, hãy bỏ qua email này: mật khẩu của bạn vẫn giữ nguyên.',
      },
    };
  }
}
