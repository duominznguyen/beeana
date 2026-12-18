import { HttpStatus, Injectable } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { ErrorCode, type SignUpInput } from '@beeana/shared';
import { AppException } from '../common/errors/app.exception.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { toAuthUser, type AuthUser } from './auth-user.js';

/** Đăng ký và kiểm tra mật khẩu. Hash mật khẩu không bao giờ rời khỏi service này. */
@Injectable()
export class CredentialsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  /** Tạo tài khoản với email chưa xác minh: gõ email vào form chưa chứng minh được là chủ email. */
  async register(input: SignUpInput): Promise<AuthUser> {
    const existing = await this.prisma.user.findUnique({
      where: { email: input.email },
      select: { id: true },
    });
    if (existing) {
      throw new AppException(ErrorCode.EMAIL_TAKEN, 'Email already registered', HttpStatus.CONFLICT);
    }
    const passwordHash = await this.passwordHasher.hash(input.password);
    try {
      const user = await this.prisma.user.create({
        data: {
          email: input.email,
          passwordHash,
          firstName: input.firstName,
          lastName: input.lastName,
        },
      });
      return toAuthUser(user)!;
    } catch (error) {
      // Hai lượt đăng ký cùng email chạy song song: unique constraint chặn lượt thứ hai
      if (isUniqueViolation(error)) {
        throw new AppException(ErrorCode.EMAIL_TAKEN, 'Email already registered', HttpStatus.CONFLICT);
      }
      throw error;
    }
  }

  /**
   * User nếu đúng email và mật khẩu. Sai email hay sai mật khẩu đều cùng một lỗi và cùng thời gian
   * xử lý (verify() kiểm tra hash giả khi không có tài khoản), để không lộ email nào đã đăng ký.
   */
  async verify(email: string, password: string): Promise<AuthUser> {
    const found = await this.prisma.user.findUnique({ where: { email } });
    const valid = await this.passwordHasher.verify(password, found?.passwordHash);
    if (!valid || !found?.passwordHash) {
      throw new AppException(
        ErrorCode.INVALID_CREDENTIALS,
        'Invalid email or password',
        HttpStatus.UNAUTHORIZED,
      );
    }
    const user = toAuthUser(found);
    if (!user) {
      // Chỉ báo bị khóa khi mật khẩu đúng, để không lộ trạng thái tài khoản cho người đoán mò
      throw new AppException(ErrorCode.ACCOUNT_SUSPENDED, 'Account is suspended', HttpStatus.FORBIDDEN);
    }
    // Tham số hash đã đổi từ lúc lưu: nâng cấp ngay khi còn mật khẩu gốc
    if (this.passwordHasher.needsRehash(found.passwordHash)) {
      await this.prisma.user.update({
        where: { id: found.id },
        data: { passwordHash: await this.passwordHasher.hash(password) },
      });
    }
    return user;
  }
}

function isUniqueViolation(error: unknown) {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: unknown }).code === 'P2002'
  );
}
