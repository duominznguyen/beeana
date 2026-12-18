import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    // Không dùng env() của Prisma vì nó báo lỗi ngay cả với `prisma generate` (không cần DB),
    // làm hỏng `pnpm install` trên máy mới clone hoặc CI chưa có .env.
    // Các lệnh cần DB (migrate, seed, studio) vẫn báo lỗi nếu thiếu DATABASE_URL.
    url: process.env.DATABASE_URL ?? '',
  },
});
