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
  /** Origin của web, dùng cho CORS và để dựng link trong email */
  WEB_ORIGIN: z.url().default('http://localhost:3100'),

  DATABASE_URL: z.url(),

  // Lưu trữ S3 (MinIO khi dev)
  S3_ENDPOINT: z.url(),
  S3_REGION: z.string().min(1),
  S3_ACCESS_KEY: z.string().min(1),
  S3_SECRET_KEY: z.string().min(1),
  /** MinIO cần path-style (http://host/bucket/key); AWS S3 dùng virtual-hosted nên đặt false */
  S3_FORCE_PATH_STYLE: z.stringbool().default(true),
  S3_PUBLIC_BUCKET: z.string().min(1),
  /** URL công khai của bucket public (CDN khi lên production). Bỏ trống thì dùng S3_ENDPOINT/S3_PUBLIC_BUCKET */
  S3_PUBLIC_URL: z.url().optional(),
  S3_PRIVATE_BUCKET: z.string().min(1),

  // Email
  /** vd smtp://localhost:1025 (Mailpit) hoặc smtp://user:pass@smtp.example.com:587 */
  SMTP_URL: z.url(),
  MAIL_FROM: z.string().min(1),
});

export type Env = z.infer<typeof envSchema>;
