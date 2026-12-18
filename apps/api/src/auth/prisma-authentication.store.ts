import { Injectable } from '@nestjs/common';
import {
  AuthenticationStorage,
  type EmailTokenPurpose,
  type EmailTokenRecord,
  type EmailTokenStore,
  type MfaState,
  type OidcStateStore,
  type OidcTransaction,
  type SessionRecord,
  type SessionStore,
} from '@nestjs/authentication';
import {
  EmailTokenPurpose as DbEmailTokenPurpose,
  Prisma,
  type Session,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { toAuthUser } from './auth-user.js';

const PURPOSE_TO_DB: Record<EmailTokenPurpose, DbEmailTokenPurpose> = {
  'email-verification': DbEmailTokenPurpose.EMAIL_VERIFICATION,
  'password-reset': DbEmailTokenPurpose.PASSWORD_RESET,
};
const PURPOSE_FROM_DB: Record<DbEmailTokenPurpose, EmailTokenPurpose> = {
  EMAIL_VERIFICATION: 'email-verification',
  PASSWORD_RESET: 'password-reset',
};

/**
 * Nơi @nestjs/authentication lưu phiên đăng nhập, lượt đăng nhập Google đang dở
 * và link trong email, trên PostgreSQL qua Prisma.
 *
 * Các thao tác quyết định "chỉ được dùng một lần" đều là một câu lệnh có điều kiện,
 * không đọc rồi mới ghi, nên vẫn đúng khi chạy nhiều instance API cùng lúc.
 * Quy tắc của từng hàm nằm trong comment của interface tương ứng trong package;
 * test/prisma-authentication.store.e2e-spec.ts chạy bộ test hợp đồng của package.
 */
@Injectable()
export class PrismaAuthenticationStore
  implements SessionStore, OidcStateStore, EmailTokenStore
{
  /** Số link/lượt đăng nhập đang chờ giữ lại tối đa mỗi bảng: ai cũng tạo được chúng. */
  protected readonly maxPending: number = 100_000;

  constructor(
    private readonly prisma: PrismaService,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({
      sessions: this,
      oidcStates: this,
      emailTokens: this,
    });
  }

  // Phiên đăng nhập

  async getSession(id: string): Promise<SessionRecord | undefined> {
    // Đọc user cùng câu truy vấn, mới ở mỗi request: khóa user là có hiệu lực ngay
    const row = await this.prisma.session.findUnique({
      where: { id },
      include: { user: true },
    });
    if (!row) {
      return undefined;
    }
    const { user, ...session } = row;
    return { ...toSessionRecord(session), extra: { user: toAuthUser(user) } };
  }

  async createSession(record: SessionRecord): Promise<void> {
    await this.prisma.session.create({
      data: {
        id: record.id,
        userId: record.userId,
        createdAt: record.createdAt,
        expiresAt: record.expiresAt,
        lastActiveAt: record.lastActiveAt,
        mfa: record.mfa ?? null,
        metadata: (record.metadata as Prisma.InputJsonObject | undefined) ?? Prisma.DbNull,
      },
    });
    await this.prisma.session.deleteMany({
      where: { expiresAt: { lte: record.createdAt } },
    });
  }

  async touchSession(id: string, lastActiveAt: Date): Promise<void> {
    // Có điều kiện: phiên đã bị xóa (đăng xuất) thì không sống lại
    await this.prisma.session.updateMany({
      where: { id, lastActiveAt: { lt: lastActiveAt } },
      data: { lastActiveAt },
    });
  }

  async deleteSession(id: string): Promise<boolean> {
    const { count } = await this.prisma.session.deleteMany({ where: { id } });
    return count > 0;
  }

  async listUserSessions(userId: string): Promise<SessionRecord[]> {
    const rows = await this.prisma.session.findMany({ where: { userId } });
    return rows.map(toSessionRecord);
  }

  async deleteUserSessions(userId: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { userId } });
  }

  // Lượt đăng nhập Google đang dở

  async saveOidcState({ link, ...login }: OidcTransaction): Promise<void> {
    await this.prisma.oidcLogin.create({
      data: {
        ...login,
        linkUserId: link?.userId ?? null,
        linkSessionId: link?.sessionId ?? null,
      },
    });
    await this.trimOidcLogins(login.createdAt);
  }

  async consumeOidcState(state: string): Promise<OidcTransaction | undefined> {
    // DELETE … RETURNING: một callback chỉ được chấp nhận một lần
    const [row] = await this.prisma.$queryRaw<OidcLoginRow[]>`
      DELETE FROM "OidcLogin" WHERE "state" = ${state}
      RETURNING "state", "provider", "codeVerifier", "nonce", "redirectTo",
                "linkUserId", "linkSessionId", "createdAt", "expiresAt"`;
    if (!row) {
      return undefined;
    }
    const { linkUserId, linkSessionId, nonce, redirectTo, ...login } = row;
    return {
      ...login,
      ...(nonce !== null && { nonce }),
      ...(redirectTo !== null && { redirectTo }),
      ...(linkUserId !== null &&
        linkSessionId !== null && {
          link: { userId: linkUserId, sessionId: linkSessionId },
        }),
    };
  }

  // Link xác minh email và đặt lại mật khẩu

  async saveEmailToken(record: EmailTokenRecord): Promise<void> {
    await this.prisma.emailToken.create({
      data: {
        id: record.id,
        purpose: PURPOSE_TO_DB[record.purpose],
        userId: record.userId,
        email: record.email,
        fingerprint: record.fingerprint ?? null,
        createdAt: record.createdAt,
        expiresAt: record.expiresAt,
      },
    });
    await this.trimEmailTokens(record.createdAt);
  }

  async consumeEmailToken(
    id: string,
    purpose: EmailTokenPurpose,
  ): Promise<EmailTokenRecord | undefined> {
    // DELETE … RETURNING: một link chỉ dùng được một lần
    const [row] = await this.prisma.$queryRaw<EmailTokenRow[]>`
      DELETE FROM "EmailToken"
      WHERE "id" = ${id} AND "purpose" = ${PURPOSE_TO_DB[purpose]}::"EmailTokenPurpose"
      RETURNING "id", "purpose", "userId", "email", "fingerprint", "createdAt", "expiresAt"`;
    if (!row) {
      return undefined;
    }
    const { fingerprint, purpose: dbPurpose, ...token } = row;
    return {
      ...token,
      purpose: PURPOSE_FROM_DB[dbPurpose],
      ...(fingerprint !== null && { fingerprint }),
    };
  }

  async deleteUserEmailTokens(
    userId: string,
    purpose: EmailTokenPurpose,
  ): Promise<void> {
    await this.prisma.emailToken.deleteMany({
      where: { userId, purpose: PURPOSE_TO_DB[purpose] },
    });
  }

  /** Xóa lượt đã hết hạn, và nếu vượt maxPending thì xóa các lượt hết hạn sớm nhất. */
  private async trimOidcLogins(now: Date) {
    await this.prisma.oidcLogin.deleteMany({ where: { expiresAt: { lte: now } } });
    const cutoff = await this.prisma.oidcLogin.findFirst({
      select: { expiresAt: true },
      orderBy: { expiresAt: 'desc' },
      skip: this.maxPending,
    });
    if (cutoff) {
      await this.prisma.oidcLogin.deleteMany({
        where: { expiresAt: { lte: cutoff.expiresAt } },
      });
    }
  }

  private async trimEmailTokens(now: Date) {
    await this.prisma.emailToken.deleteMany({ where: { expiresAt: { lte: now } } });
    const cutoff = await this.prisma.emailToken.findFirst({
      select: { expiresAt: true },
      orderBy: { expiresAt: 'desc' },
      skip: this.maxPending,
    });
    if (cutoff) {
      await this.prisma.emailToken.deleteMany({
        where: { expiresAt: { lte: cutoff.expiresAt } },
      });
    }
  }
}

interface OidcLoginRow {
  state: string;
  provider: string;
  codeVerifier: string;
  nonce: string | null;
  redirectTo: string | null;
  linkUserId: string | null;
  linkSessionId: string | null;
  createdAt: Date;
  expiresAt: Date;
}

interface EmailTokenRow {
  id: string;
  purpose: DbEmailTokenPurpose;
  userId: string;
  email: string;
  fingerprint: string | null;
  createdAt: Date;
  expiresAt: Date;
}

/** Bản ghi của package bỏ hẳn trường tùy chọn thay vì để null. */
function toSessionRecord({ mfa, metadata, ...session }: Session): SessionRecord {
  return {
    ...session,
    ...(mfa !== null && { mfa: mfa as MfaState }),
    ...(metadata !== null && { metadata: metadata as Record<string, unknown> }),
  };
}
