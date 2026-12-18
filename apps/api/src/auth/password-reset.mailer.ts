import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  PasswordResetHandler,
  type PasswordResetLink,
} from '@nestjs/authentication';
import { Mailer } from '@nestjs/mail';
import { PrismaService } from '../prisma/prisma.service.js';
import { PasswordResetMail } from './auth.mails.js';

/** Tìm tài khoản, gửi link đặt lại mật khẩu, lưu hash mật khẩu mới. */
@Injectable()
export class PasswordResetMailer extends PasswordResetHandler {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mailer: Mailer,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerHandler('passwordReset', this);
  }

  /**
   * Link gửi tới email đã lưu của tài khoản, không phải email gõ trong form.
   * Tài khoản chỉ đăng nhập Google (chưa có mật khẩu) cũng đặt được mật khẩu qua đây.
   * Tài khoản bị khóa không nhận link.
   */
  async findUser(email: string) {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, passwordHash: true, status: true },
    });
    if (!user || user.status !== 'ACTIVE') {
      return null;
    }
    return { id: user.id, email: user.email, passwordHash: user.passwordHash };
  }

  async send(link: PasswordResetLink) {
    const user = await this.prisma.user.findUnique({
      where: { id: link.userId },
      select: { firstName: true },
    });
    await this.mailer.send(PasswordResetMail, {
      to: link.email,
      data: { firstName: user?.firstName ?? '', email: link.email, url: link.url },
    });
  }

  async updatePassword(userId: string, passwordHash: string) {
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash } });
  }
}
