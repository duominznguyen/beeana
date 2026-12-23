import { z } from 'zod';

/**
 * Biến môi trường của API, được kiểm tra khi khởi động.
 * Thiếu hoặc sai kiểu thì app dừng ngay, không chạy với cấu hình hỏng.
 * Giá trị mẫu: apps/api/.env.example
 */
const optionalSecret = z
  .string()
  .trim()
  .optional()
  .transform((value) => value || undefined);

export const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().positive().default(4100),
  /**
   * Origin công khai của web. Trình duyệt gọi API qua `<WEB_ORIGIN>/api` (cùng origin, xem
   * rewrites trong apps/web/next.config.ts), nên đây cũng là origin của cookie đăng nhập,
   * của link trong email và của URL callback Google.
   */
  WEB_ORIGIN: z.url().default('http://localhost:3100'),
  /**
   * Giá trị 'trust proxy' của Express, để lấy đúng IP người dùng (giới hạn tần suất) khi API
   * đứng sau proxy. Mặc định chỉ tin proxy trên cùng máy (Next.js khi dev).
   */
  TRUST_PROXY: z.string().default('loopback'),
  /**
   * Chạy cron job (hết hạn booking chờ thanh toán / chờ host, hoàn tất chuyến đi). Job chọn dòng bằng
   * SKIP LOCKED nên nhiều tiến trình cùng bật vẫn an toàn. Test e2e tắt để tự gọi job.
   */
  CRON_ENABLED: z.stringbool().default(true),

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

  // Tìm địa chỉ (OpenStreetMap). Mặc định dùng server công khai, chỉ hợp với dev và lưu lượng nhỏ:
  // Nominatim giới hạn 1 request/giây, Photon có thể chặn khi dùng nhiều. Production nên tự host.
  GEOCODING_PHOTON_URL: z.url().default('https://photon.komoot.io'),
  GEOCODING_NOMINATIM_URL: z.url().default('https://nominatim.openstreetmap.org'),
  /** Các dịch vụ trên yêu cầu User-Agent nêu rõ ứng dụng. Mặc định: "Beeana (+<WEB_ORIGIN>)" */
  GEOCODING_USER_AGENT: z.string().min(1).optional(),

  // Đăng nhập Google (OAuth client loại "Web application" trên Google Cloud Console).
  // Để trống cả hai thì tắt đăng nhập Google.
  GOOGLE_CLIENT_ID: z.string().min(1).optional(),
  GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),

  // NestJS Observe (trace, lỗi, log, số liệu). `npx @nestjs/observe link` ghi cặp khóa vào .env.
  // Thiếu một trong hai thì không bật, không gửi gì. Chuỗi rỗng coi như chưa đặt.
  OBSERVE_APP_KEY: optionalSecret,
  OBSERVE_APP_SECRET: optionalSecret,
}).refine((env) => !env.GOOGLE_CLIENT_ID === !env.GOOGLE_CLIENT_SECRET, {
  message: 'GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set together',
  path: ['GOOGLE_CLIENT_SECRET'],
});

export type Env = z.infer<typeof envSchema>;
