import { z } from 'zod';

/**
 * Biến môi trường của API, được kiểm tra khi khởi động.
 * Thiếu hoặc sai kiểu thì app dừng ngay, không chạy với cấu hình hỏng.
 * Giá trị mẫu: apps/api/.env.example
 */
export const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().positive().default(4100),
  WEB_ORIGIN: z.url().default('http://localhost:3100'),

  DATABASE_URL: z.url(),

  S3_ENDPOINT: z.url(),
  S3_REGION: z.string().min(1),
  S3_ACCESS_KEY: z.string().min(1),
  S3_SECRET_KEY: z.string().min(1),
  S3_PUBLIC_BUCKET: z.string().min(1),
  S3_PRIVATE_BUCKET: z.string().min(1),

  SMTP_HOST: z.string().min(1),
  SMTP_PORT: z.coerce.number().int().positive(),
  MAIL_FROM: z.string().min(1),
});

export type Env = z.infer<typeof envSchema>;
