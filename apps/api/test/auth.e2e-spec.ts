import { PasswordHasher, type OidcProfile } from '@nestjs/authentication';
import { ConfigService } from '@nestjs/config';
import { InMemoryMailTransport, MailConnectionError } from '@nestjs/mail';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ErrorCode, type CurrentUser } from '@beeana/shared';
import request from 'supertest';
import { AccountLinker } from '../src/auth/account-linker.js';
import { isGoogleEnabled } from '../src/auth/auth.config.js';
import { PasswordResetMail, VerifyEmailMail } from '../src/auth/auth.mails.js';
import { AppException } from '../src/common/errors/app.exception.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp, uniqueEmail } from './helpers.js';

const PASSWORD = 'mat-khau-dung-1';

describe('Accounts (e2e)', () => {
  const mailbox = new InMemoryMailTransport();
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const createdEmails: string[] = [];

  beforeAll(async () => {
    app = await createTestApp({ mailbox });
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    const users = await prisma.user.findMany({
      where: { email: { in: createdEmails } },
      select: { id: true },
    });
    const ids = users.map((user) => user.id);
    await prisma.auditLog.deleteMany({ where: { entityId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  /** Đăng ký, trả về cookie phiên và user */
  async function signUp(label: string) {
    const email = uniqueEmail(label);
    createdEmails.push(email);
    const res = await http()
      .post('/auth/sign-up')
      .send({ firstName: 'An', lastName: 'Nguyễn', email, password: PASSWORD })
      .expect(201);
    return { email, cookie: sessionCookie(res), user: res.body as CurrentUser };
  }

  async function verifyEmail(email: string) {
    const token = mailbox
      .assertSent({ to: email, mail: VerifyEmailMail })
      .link('/verify-email')
      .searchParams.get('token');
    await http().post('/auth/email/verify').send({ token }).expect(200);
  }

  async function signIn(email: string, password = PASSWORD) {
    const res = await http().post('/auth/sign-in').send({ email, password }).expect(200);
    return sessionCookie(res);
  }

  async function createAdmin() {
    const email = uniqueEmail('admin');
    createdEmails.push(email);
    await prisma.user.create({
      data: {
        email,
        emailVerifiedAt: new Date(),
        passwordHash: await app.get(PasswordHasher).hash(PASSWORD),
        firstName: 'Quản',
        lastName: 'Trị',
        role: 'ADMIN',
      },
    });
    return signIn(email);
  }

  describe('sign-up and email verification', () => {
    it('signs the new user in, then verifies the email with the link from the email', async () => {
      const { email, cookie, user } = await signUp('signup');
      expect(user).toMatchObject({ email, emailVerified: false, role: 'USER', hasPassword: true });

      await http().get('/me').set('Cookie', cookie).expect(200);
      await verifyEmail(email);

      const me = await http().get('/me').set('Cookie', cookie).expect(200);
      expect(me.body.emailVerified).toBe(true);
    });

    it('keeps the new account when the verification email cannot be sent', async () => {
      mailbox.failNext(new MailConnectionError('SMTP server unreachable', { permanent: true }));
      const { email, cookie, user } = await signUp('mail-down');
      expect(user).toMatchObject({ email, emailVerified: false });
      mailbox.assertNotSent({ to: email });

      await http().post('/auth/email/verification').set('Cookie', cookie).expect(202);
      await verifyEmail(email);
    });

    it('rejects an email that is already registered', async () => {
      const { email } = await signUp('taken');
      const res = await http()
        .post('/auth/sign-up')
        .send({ firstName: 'B', lastName: 'C', email: email.toUpperCase(), password: PASSWORD })
        .expect(409);
      expect(res.body.error.code).toBe(ErrorCode.EMAIL_TAKEN);
    });

    it('returns translation keys as validation messages', async () => {
      const res = await http()
        .post('/auth/sign-up')
        .send({ firstName: '', lastName: 'C', email: 'not-an-email', password: 'short' })
        .expect(400);
      expect(res.body.error.code).toBe(ErrorCode.VALIDATION_FAILED);
      expect(res.body.error.issues).toEqual(
        expect.arrayContaining([
          { path: 'firstName', message: 'required' },
          { path: 'email', message: 'emailInvalid' },
          { path: 'password', message: 'passwordTooShort' },
        ]),
      );
    });

    it('refuses an unknown verification token', async () => {
      const res = await http().post('/auth/email/verify').send({ token: 'nope' }).expect(400);
      expect(res.body.error.code).toBe(ErrorCode.INVALID_LINK);
    });
  });

  describe('sign-in and sign-out', () => {
    it('answers a wrong password and an unknown email the same way', async () => {
      const { email } = await signUp('wrongpw');
      for (const body of [
        { email, password: 'sai-mat-khau' },
        { email: uniqueEmail('nobody'), password: PASSWORD },
      ]) {
        const res = await http().post('/auth/sign-in').send(body).expect(401);
        expect(res.body.error.code).toBe(ErrorCode.INVALID_CREDENTIALS);
      }
    });

    it('ends the session on sign-out', async () => {
      const { email } = await signUp('signout');
      const cookie = await signIn(email);
      await http().get('/me').set('Cookie', cookie).expect(200);
      await http().post('/auth/sign-out').set('Cookie', cookie).expect(204);
      await http().get('/me').set('Cookie', cookie).expect(401);
    });

    it('refuses a sign-in posted from another website (login CSRF)', async () => {
      const { email } = await signUp('csrf');
      await http()
        .post('/auth/sign-in')
        .set('Origin', 'https://evil.example')
        .send({ email, password: PASSWORD })
        .expect(403);
    });

    it('accepts writes from the web origin (requests proxied by Next.js)', async () => {
      const { email } = await signUp('origin');
      await http()
        .post('/auth/sign-in')
        .set('Origin', 'http://localhost:3100')
        .send({ email, password: PASSWORD })
        .expect(200);
    });
  });

  describe('password reset', () => {
    it('sets a new password, verifies the email and signs out every old session', async () => {
      const { email, cookie: oldSession } = await signUp('reset');
      await http().post('/auth/password/forgot').send({ email }).expect(202);
      // Email được gửi sau khi đã trả response
      const mail = await vi.waitFor(() => mailbox.assertSent({ to: email, mail: PasswordResetMail }));
      const token = mail.link('/reset-password').searchParams.get('token');

      const res = await http()
        .post('/auth/password/reset')
        .send({ token, password: 'mat-khau-moi-2' })
        .expect(200);
      const newSession = sessionCookie(res);

      await http().get('/me').set('Cookie', oldSession).expect(401);
      const me = await http().get('/me').set('Cookie', newSession).expect(200);
      expect(me.body.emailVerified).toBe(true);
      await http().post('/auth/sign-in').send({ email, password: PASSWORD }).expect(401);
      await signIn(email, 'mat-khau-moi-2');

      // Link chỉ dùng được một lần
      const again = await http()
        .post('/auth/password/reset')
        .send({ token, password: 'mat-khau-moi-3' })
        .expect(400);
      expect(again.body.error.code).toBe(ErrorCode.INVALID_LINK);
    });

    it('answers 202 for an email that has no account', async () => {
      await http().post('/auth/password/forgot').send({ email: uniqueEmail('ghost') }).expect(202);
    });
  });

  describe('Google account linking', () => {
    const linker = () => app.get(AccountLinker);
    const profile = (email: string, overrides: Partial<OidcProfile> = {}): OidcProfile => ({
      provider: 'google',
      subject: `google-${crypto.randomUUID()}`,
      email,
      emailVerified: true,
      claims: { given_name: 'Bình', family_name: 'Trần' },
      ...overrides,
    });
    const codeOf = async (promise: Promise<unknown>) =>
      promise.then(
        () => 'resolved',
        (error: unknown) => (error instanceof AppException ? error.code : String(error)),
      );

    it('signs a verified password account in with Google and keeps the same user', async () => {
      const { email, user } = await signUp('google-link');
      await verifyEmail(email);
      const google = profile(email);

      expect(await linker().resolveUser(google, { accessToken: 'x' }, {})).toEqual({ id: user.id });
      // Lần sau: tìm theo (provider, subject), dù email Google đã đổi
      expect(
        await linker().resolveUser({ ...google, email: 'khac@gmail.com' }, { accessToken: 'x' }, {}),
      ).toEqual({ id: user.id });
    });

    it('creates a verified account for a new Google user', async () => {
      const email = uniqueEmail('google-new');
      createdEmails.push(email);
      const { id } = (await linker().resolveUser(profile(email), { accessToken: 'x' }, {}))!;
      const user = await prisma.user.findUniqueOrThrow({ where: { id } });
      expect(user).toMatchObject({ email, firstName: 'Bình', lastName: 'Trần', passwordHash: null });
      expect(user.emailVerifiedAt).not.toBeNull();
    });

    it('refuses to merge into an account whose email is not verified (pre-hijacking)', async () => {
      const { email } = await signUp('google-unverified');
      expect(await codeOf(linker().resolveUser(profile(email), { accessToken: 'x' }, {}))).toBe(
        ErrorCode.OAUTH_ACCOUNT_UNVERIFIED,
      );
    });

    it('refuses a Google email that Google has not verified', async () => {
      const google = profile(uniqueEmail('google-nv'), { emailVerified: false });
      expect(await codeOf(linker().resolveUser(google, { accessToken: 'x' }, {}))).toBe(
        ErrorCode.OAUTH_EMAIL_UNVERIFIED,
      );
    });

    it('refuses to connect a Google account that belongs to someone else', async () => {
      const first = await signUp('google-owner');
      await verifyEmail(first.email);
      const google = profile(first.email);
      await linker().resolveUser(google, { accessToken: 'x' }, {});

      const second = await signUp('google-other');
      expect(
        await codeOf(linker().resolveUser(google, { accessToken: 'x' }, { linkTo: { id: second.user.id } })),
      ).toBe(ErrorCode.OAUTH_ACCOUNT_IN_USE);
    });

    // apps/api/.env có thể có hoặc không có OAuth client: kết quả phải khớp với cấu hình đang chạy
    it('reports whether Google sign-in is configured, and hides its routes when it is not', async () => {
      const enabled = isGoogleEnabled(app.get(ConfigService));
      const res = await http().get('/auth/providers').expect(200);
      expect(res.body).toEqual({ google: enabled });
      if (!enabled) {
        await http().get('/auth/oidc/google/login').expect(404);
      }
    });
  });

  describe('admin', () => {
    it('lets only admins list users', async () => {
      const { cookie } = await signUp('not-admin');
      await http().get('/admin/users').expect(401);
      await http().get('/admin/users').set('Cookie', cookie).expect(403);

      const admin = await createAdmin();
      const res = await http().get('/admin/users?limit=2').set('Cookie', admin).expect(200);
      expect(res.body.items).toHaveLength(2);
      expect(res.body.items[0]).not.toHaveProperty('passwordHash');
    });

    it('signs a suspended user out at once, and lets them back in after unsuspending', async () => {
      const admin = await createAdmin();
      const target = await signUp('suspend');

      await http()
        .post(`/admin/users/${target.user.id}/suspend`)
        .set('Cookie', admin)
        .send({ reason: 'Spam' })
        .expect(200);
      await http().get('/me').set('Cookie', target.cookie).expect(401);
      const refused = await http()
        .post('/auth/sign-in')
        .send({ email: target.email, password: PASSWORD })
        .expect(403);
      expect(refused.body.error.code).toBe(ErrorCode.ACCOUNT_SUSPENDED);

      const detail = await http()
        .post(`/admin/users/${target.user.id}/unsuspend`)
        .set('Cookie', admin)
        .expect(200);
      expect(detail.body.status).toBe('ACTIVE');
      expect(detail.body.history.map((entry: { action: string }) => entry.action)).toEqual([
        'user.unsuspended',
        'user.suspended',
      ]);
      await signIn(target.email);
    });

    it('does not let an admin suspend themselves', async () => {
      const admin = await createAdmin();
      const me = await http().get('/me').set('Cookie', admin).expect(200);
      const res = await http()
        .post(`/admin/users/${me.body.id}/suspend`)
        .set('Cookie', admin)
        .send({ reason: 'Thử' })
        .expect(403);
      expect(res.body.error.code).toBe(ErrorCode.CANNOT_MODIFY_SELF);
    });
  });

  describe('profiles', () => {
    it('shows a public profile without the email or the last name', async () => {
      const { user } = await signUp('public');
      const res = await http().get(`/users/${user.id}`).expect(200);
      expect(res.body).toMatchObject({ id: user.id, firstName: 'An' });
      expect(res.body).not.toHaveProperty('email');
      expect(res.body).not.toHaveProperty('lastName');
    });

    it('updates the profile and uploads an avatar straight to storage', async () => {
      const { cookie } = await signUp('avatar');
      const updated = await http()
        .patch('/me')
        .set('Cookie', cookie)
        .send({ firstName: 'Lan', lastName: 'Phạm', bio: 'Thích đi biển' })
        .expect(200);
      expect(updated.body).toMatchObject({ firstName: 'Lan', bio: 'Thích đi biển' });

      const png = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
        'base64',
      );
      const ticket = await http()
        .post('/me/avatar/upload')
        .set('Cookie', cookie)
        .send({ contentType: 'image/png', size: png.length })
        .expect(201);
      const put = await fetch(ticket.body.url, { method: 'PUT', headers: ticket.body.headers, body: png });
      expect(put.ok).toBe(true);

      const me = await http()
        .put('/me/avatar')
        .set('Cookie', cookie)
        .send({ key: ticket.body.key })
        .expect(200);
      const avatar = await fetch(me.body.avatarUrl);
      expect(avatar.status).toBe(200);

      // Key của người khác hoặc chưa upload thì không gắn được
      const bad = await http()
        .put('/me/avatar')
        .set('Cookie', cookie)
        .send({ key: 'avatars/someone-else/x.png' })
        .expect(400);
      expect(bad.body.error.code).toBe(ErrorCode.UPLOAD_INVALID);

      await http().delete('/me/avatar').set('Cookie', cookie).expect(200);
    });
  });
});

/** Cookie phiên "__Host-sid=…" từ response, để gửi lại ở request sau */
function sessionCookie(res: request.Response): string {
  const header = res.headers['set-cookie'] as unknown as string[] | undefined;
  const cookie = header?.find((value) => value.startsWith('__Host-sid='));
  if (!cookie) {
    throw new Error('No session cookie in the response');
  }
  return cookie.split(';')[0];
}
