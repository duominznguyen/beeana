import { envSchema } from './env.js';

const required = {
  DATABASE_URL: 'postgresql://beeana:beeana@localhost:5433/beeana',
  S3_ENDPOINT: 'http://localhost:9000',
  S3_REGION: 'us-east-1',
  S3_ACCESS_KEY: 'beeana',
  S3_SECRET_KEY: 'beeana-secret',
  S3_PUBLIC_BUCKET: 'beeana-public',
  S3_PRIVATE_BUCKET: 'beeana-private',
  SMTP_URL: 'smtp://localhost:1025',
  MAIL_FROM: 'Beeana <no-reply@beeana.local>',
};

describe('envSchema', () => {
  it('coi biến không bắt buộc để trống (Docker Compose truyền KEY=) là chưa đặt', () => {
    const env = envSchema.parse({
      ...required,
      S3_PUBLIC_URL: '',
      GEOCODING_USER_AGENT: ' ',
      GOOGLE_CLIENT_ID: '',
      GOOGLE_CLIENT_SECRET: '',
      OBSERVE_APP_KEY: '',
      OBSERVE_APP_SECRET: '',
      SMTP_STARTTLS: '',
    });
    expect(env).toMatchObject({
      S3_PUBLIC_URL: undefined,
      GEOCODING_USER_AGENT: undefined,
      GOOGLE_CLIENT_ID: undefined,
      GOOGLE_CLIENT_SECRET: undefined,
      OBSERVE_APP_KEY: undefined,
      OBSERVE_APP_SECRET: undefined,
      SMTP_STARTTLS: undefined,
    });
  });

  it('vẫn kiểm tra giá trị khi đã đặt', () => {
    expect(envSchema.safeParse({ ...required, S3_PUBLIC_URL: 'not a url' }).success).toBe(false);
    expect(envSchema.safeParse({ ...required, GOOGLE_CLIENT_ID: 'id' }).success).toBe(false);
    expect(envSchema.safeParse({ ...required, SMTP_STARTTLS: 'maybe' }).success).toBe(false);
    expect(
      envSchema.parse({ ...required, S3_PUBLIC_URL: 'https://storage.beeana.vn/beeana-public' })
        .S3_PUBLIC_URL,
    ).toBe('https://storage.beeana.vn/beeana-public');
  });
});
