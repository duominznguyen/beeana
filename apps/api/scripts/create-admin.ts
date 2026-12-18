/**
 * Tạo tài khoản admin đầu tiên, hoặc cấp quyền admin cho một tài khoản đã có.
 *
 *   pnpm --filter @beeana/api admin:create -- --email admin@beeana.vn --first-name An --last-name Nguyễn
 *
 * Tài khoản mới: mật khẩu lấy từ biến môi trường ADMIN_PASSWORD, không có thì sinh ngẫu nhiên
 * và in ra một lần. Email được coi là đã xác minh. Tài khoản đã có: chỉ đổi role thành ADMIN.
 */
import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { parseArgs } from 'node:util';
import { PasswordHasher } from '@nestjs/authentication';
import { PASSWORD_MIN_LENGTH, emailField, nameField } from '@beeana/shared';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

const { values } = parseArgs({
  options: {
    email: { type: 'string' },
    'first-name': { type: 'string', default: 'Admin' },
    'last-name': { type: 'string', default: 'Beeana' },
  },
});

const email = emailField.parse(values.email ?? '');
const firstName = nameField.parse(values['first-name']);
const lastName = nameField.parse(values['last-name']);

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

async function main() {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    await prisma.user.update({ where: { id: existing.id }, data: { role: 'ADMIN' } });
    await prisma.auditLog.create({
      data: { action: 'user.admin_granted', entityType: 'User', entityId: existing.id, metadata: { via: 'cli' } },
    });
    console.log(`${email} đã có tài khoản, đã cấp quyền admin.`);
    return;
  }

  const generated = !process.env.ADMIN_PASSWORD;
  const password = process.env.ADMIN_PASSWORD ?? randomBytes(12).toString('base64url');
  if (password.length < PASSWORD_MIN_LENGTH) {
    throw new Error(`ADMIN_PASSWORD phải có ít nhất ${PASSWORD_MIN_LENGTH} ký tự`);
  }
  const user = await prisma.user.create({
    data: {
      email,
      emailVerifiedAt: new Date(),
      passwordHash: await new PasswordHasher().hash(password),
      firstName,
      lastName,
      role: 'ADMIN',
    },
  });
  await prisma.auditLog.create({
    data: { action: 'user.admin_granted', entityType: 'User', entityId: user.id, metadata: { via: 'cli' } },
  });
  console.log(`Đã tạo admin ${email}.`);
  if (generated) {
    console.log(`Mật khẩu (chỉ hiện một lần, hãy đổi sau khi đăng nhập): ${password}`);
  }
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
