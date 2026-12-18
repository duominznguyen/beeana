import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import {
  AuthenticationStorage,
  type AuthenticationStorageSources,
  type EmailTokenStore,
  type OidcStateStore,
  type SessionRecord,
  type SessionStore,
} from '@nestjs/authentication';
import { authenticationStoreContract } from '@nestjs/authentication/testing';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaAuthenticationStore } from '../src/auth/prisma-authentication.store.js';
import { PrismaClient } from '../src/generated/prisma/client.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';

/*
 * Bộ test hợp đồng của @nestjs/authentication cho PrismaAuthenticationStore, gồm cả các ca
 * chạy song song (concurrent: true): hai request dùng cùng một link, đăng xuất trong lúc request
 * đang chạy... Store đọc rồi mới ghi sẽ trượt các ca này.
 *
 * Chạy trên một database riêng, tạo mới mỗi lần: bộ test xóa sạch các bảng phiên giữa các ca,
 * không được đụng vào database dev mà các test e2e khác đang dùng song song.
 */

const DATABASE = 'beeana_auth_store_contract';
const mainUrl = process.env.DATABASE_URL!;
const contractUrl = withDatabase(mainUrl, DATABASE);

/** Store giữ tối đa 3 mục đang chờ mỗi bảng, để bộ test kiểm tra được giới hạn (maxPending). */
class CappedStore extends PrismaAuthenticationStore {
  protected override readonly maxPending = 3;
}

describe('PrismaAuthenticationStore (contract)', () => {
  let prisma: PrismaClient;
  let ids: UserIds;

  beforeAll(async () => {
    const admin = new PrismaClient({ adapter: new PrismaPg({ connectionString: mainUrl }) });
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${DATABASE}" WITH (FORCE)`);
    await admin.$executeRawUnsafe(`CREATE DATABASE "${DATABASE}"`);
    await admin.$disconnect();
    // Đúng các migration thật của app
    const prismaCli = join(import.meta.dirname, '..', 'node_modules', 'prisma', 'build', 'index.js');
    execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
      cwd: join(import.meta.dirname, '..'),
      env: { ...process.env, DATABASE_URL: contractUrl },
      stdio: 'ignore',
    });
    prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: contractUrl, max: 10 }) });
    ids = new UserIds(prisma);
  }, 60_000);

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  async function emptyStore(): Promise<AuthenticationStorageSources> {
    await prisma.$executeRaw`TRUNCATE "Session", "EmailToken", "OidcLogin"`;
    const store = new CappedStore(prisma as unknown as PrismaService, new AuthenticationStorage());
    return withUserIds(store, ids);
  }

  for (const c of authenticationStoreContract(emptyStore, {
    contracts: ['sessions', 'oidcStates', 'emailTokens'],
    concurrent: true,
    maxPending: 3,
  })) {
    it(c.name, () => c.run());
  }
});

function withDatabase(url: string, database: string) {
  const parsed = new URL(url);
  parsed.pathname = `/${database}`;
  return parsed.toString();
}

/**
 * Bộ test dùng userId tự do ("user-<uuid>"), còn bảng của app có khóa ngoại UUID tới User.
 * Lớp này tạo một User thật cho mỗi userId của bộ test, và đổi qua lại hai loại id.
 */
class UserIds {
  private readonly real = new Map<string, Promise<string>>();
  private readonly test = new Map<string, string>();

  constructor(private readonly prisma: PrismaClient) {}

  toReal(testId: string): Promise<string> {
    let id = this.real.get(testId);
    if (!id) {
      // Giữ promise: các lời gọi song song với cùng userId dùng chung một User
      id = this.prisma.user
        .create({
          data: { email: `${randomUUID()}@contract.test`, firstName: 'Contract', lastName: 'Test' },
          select: { id: true },
        })
        .then(({ id: realId }) => {
          this.test.set(realId, testId);
          return realId;
        });
      this.real.set(testId, id);
    }
    return id;
  }

  toTest(realId: string): string {
    return this.test.get(realId) ?? realId;
  }
}

function withUserIds(store: PrismaAuthenticationStore, ids: UserIds): AuthenticationStorageSources {
  const session = (record: SessionRecord | undefined) =>
    record && { ...record, userId: ids.toTest(record.userId) };

  const sessions: SessionStore = {
    getSession: async (id) => session(await store.getSession(id)),
    createSession: async (record) =>
      store.createSession({ ...record, userId: await ids.toReal(record.userId) }),
    touchSession: (id, lastActiveAt) => store.touchSession(id, lastActiveAt),
    deleteSession: (id) => store.deleteSession(id),
    listUserSessions: async (userId) =>
      (await store.listUserSessions(await ids.toReal(userId))).map((record) => session(record)!),
    deleteUserSessions: async (userId) => store.deleteUserSessions(await ids.toReal(userId)),
  };

  const oidcStates: OidcStateStore = {
    saveOidcState: async (login) =>
      store.saveOidcState(
        login.link
          ? { ...login, link: { ...login.link, userId: await ids.toReal(login.link.userId) } }
          : login,
      ),
    consumeOidcState: async (state) => {
      const login = await store.consumeOidcState(state);
      return login?.link
        ? { ...login, link: { ...login.link, userId: ids.toTest(login.link.userId) } }
        : login;
    },
  };

  const emailTokens: EmailTokenStore = {
    saveEmailToken: async (record) =>
      store.saveEmailToken({ ...record, userId: await ids.toReal(record.userId) }),
    consumeEmailToken: async (id, purpose) => {
      const record = await store.consumeEmailToken(id, purpose);
      return record && { ...record, userId: ids.toTest(record.userId) };
    },
    deleteUserEmailTokens: async (userId, purpose) =>
      store.deleteUserEmailTokens(await ids.toReal(userId), purpose),
  };

  return { sessions, oidcStates, emailTokens };
}
