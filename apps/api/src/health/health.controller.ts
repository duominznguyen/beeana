import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { Storage } from '@nestjs/storage';
import { SkipThrottle } from '@nestjs/throttler';
import { PrismaService } from '../prisma/prisma.service.js';
import { PUBLIC_DISK } from '../storage/storage.config.js';

/** Mỗi phần phụ thuộc phải trả lời trong khoảng này, quá thì coi như hỏng */
const PROBE_TIMEOUT_MS = 3000;
/** Key không có thật: chỉ cần kho file trả lời được (có hay không), không đọc file nào */
const STORAGE_PROBE_KEY = '.health-check';

type Probe = 'up' | 'down';

@Public()
// Docker và proxy gọi liên tục: không tính vào giới hạn tần suất
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: Storage,
  ) {}

  /** API đang chạy, kết nối được PostgreSQL và kho file (MinIO/S3). Một phần hỏng thì 503. */
  @Get()
  async check() {
    const [database, storage] = await Promise.all([
      probe(() => this.prisma.$queryRaw`SELECT 1`),
      probe((signal) => this.storage.disk(PUBLIC_DISK).exists(STORAGE_PROBE_KEY, { signal })),
    ]);
    if (database === 'down' || storage === 'down') {
      throw new ServiceUnavailableException(`database ${database}, storage ${storage}`);
    }
    return { status: 'ok', database, storage };
  }
}

async function probe(run: (signal: AbortSignal) => Promise<unknown>): Promise<Probe> {
  const controller = new AbortController();
  const { signal } = controller;
  const timer = setTimeout(() => controller.abort(new Error('Health probe timed out')), PROBE_TIMEOUT_MS);
  try {
    await Promise.race([
      run(signal),
      // Truy vấn database không nhận signal: dừng chờ khi hết giờ
      new Promise((_, reject) =>
        signal.addEventListener('abort', () => reject(signal.reason), {
          once: true,
        }),
      ),
    ]);
    return 'up';
  } catch {
    return 'down';
  } finally {
    clearTimeout(timer);
  }
}
