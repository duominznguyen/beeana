/**
 * Xét Superhost ngay, không chờ cron (cron tự chạy 00:00 ngày đầu mỗi quý, giờ Việt Nam).
 *
 *   pnpm --filter @beeana/api build
 *   pnpm --filter @beeana/api superhost:evaluate                     # ngày xét là hôm nay
 *   pnpm --filter @beeana/api superhost:evaluate --date=2027-01-01
 *   pnpm --filter @beeana/api superhost:evaluate --host=<user id> --host=<user id>   # chỉ vài host
 *
 * Kỳ xét là 12 tháng kết thúc ngay trước ngày xét; mỗi kỳ chỉ xét một lần, chạy lại không đổi gì.
 * Chạy bằng node trên bản build chứ không bằng tsx: DI của Nest cần decorator metadata mà tsx không sinh.
 */
import { parseArgs } from 'node:util';
import { dateField, todayInVietnam } from '@beeana/shared';
import { z } from 'zod';

const { values } = parseArgs({
  options: { date: { type: 'string' }, host: { type: 'string', multiple: true } },
});
const evaluationDay = values.date ? dateField.parse(values.date) : todayInVietnam();
const hostIds = values.host?.map((id) => z.uuid().parse(id));

// Chỉ chạy một việc rồi thoát: không bật cron của app. Đặt trước khi nạp AppModule (đọc env lúc import).
process.env.CRON_ENABLED = 'false';
const { NestFactory } = await import('@nestjs/core');
const { AppModule } = await import('../app.module.js');
const { SuperhostService } = await import('../hosting/superhost.service.js');

// Chỉ in kết quả (và cảnh báo, lỗi), không in log khởi động của từng module
const app = await NestFactory.createApplicationContext(AppModule, { logger: ['warn', 'error'] });
try {
  const result = await app.get(SuperhostService).evaluate(evaluationDay, hostIds);
  console.log(
    `Ngày xét ${evaluationDay}: ${result.evaluated} host, cấp mới ${result.granted}, thu hồi ${result.revoked}.`,
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await app.close();
}
