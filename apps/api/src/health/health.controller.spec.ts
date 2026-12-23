import { ServiceUnavailableException } from '@nestjs/common';
import { Storage } from '@nestjs/storage';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service.js';
import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  const prisma = { $queryRaw: vi.fn() };
  const disk = { exists: vi.fn() };
  const storage = { disk: () => disk };
  let controller: HealthController;

  beforeEach(async () => {
    prisma.$queryRaw.mockReset().mockResolvedValue([{ '?column?': 1 }]);
    disk.exists.mockReset().mockResolvedValue(false);
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        { provide: PrismaService, useValue: prisma },
        { provide: Storage, useValue: storage },
      ],
    }).compile();
    controller = moduleRef.get(HealthController);
  });

  it('trả về ok khi database và kho file phản hồi', async () => {
    await expect(controller.check()).resolves.toEqual({
      status: 'ok',
      database: 'up',
      storage: 'up',
    });
  });

  it('trả về 503 khi không kết nối được database', async () => {
    prisma.$queryRaw.mockRejectedValue(new Error('connection refused'));
    await expect(controller.check()).rejects.toThrow(
      new ServiceUnavailableException('database down, storage up'),
    );
  });

  it('trả về 503 khi kho file không trả lời', async () => {
    disk.exists.mockRejectedValue(new Error('connect ECONNREFUSED'));
    await expect(controller.check()).rejects.toThrow(
      new ServiceUnavailableException('database up, storage down'),
    );
  });

  it('coi phần phụ thuộc treo quá 3 giây là hỏng', async () => {
    vi.useFakeTimers();
    try {
      prisma.$queryRaw.mockReturnValue(new Promise(() => {}));
      const result = expect(controller.check()).rejects.toThrow(
        'database down, storage up',
      );
      await vi.advanceTimersByTimeAsync(3000);
      await result;
    } finally {
      vi.useRealTimers();
    }
  });
});
