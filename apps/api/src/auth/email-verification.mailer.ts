import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  EmailVerificationHandler,
  type EmailVerificationLink,
} from '@nestjs/authentication';
import { Mailer } from '@nestjs/mail';
import { PrismaService } from '../prisma/prisma.service.js';
import { VerifyEmailMail } from './auth.mails.js';

/** Gửi link xác minh email, và ghi nhận email đã xác minh khi link được dùng. */
@Injectable()
export class EmailVerificationMailer extends EmailVerificationHandler {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mailer: Mailer,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerHandler('emailVerification', this);
  }

  async send(link: EmailVerificationLink) {
    const user = await this.prisma.user.findUnique({
      where: { id: link.userId },
      select: { firstName: true },
    });
    await this.mailer.send(VerifyEmailMail, {
      to: link.email,
      data: { firstName: user?.firstName ?? '', email: link.email, url: link.url },
    });
  }

  /** Chỉ khi user vẫn dùng đúng email đã nhận link: link gửi tới email cũ không xác minh gì cả. */
  async markVerified(userId: string, email: string) {
    const { count } = await this.prisma.user.updateMany({
      where: { id: userId, email },
      data: { emailVerifiedAt: new Date() },
    });
    return count > 0;
  }
}
