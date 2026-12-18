import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Storage, type StorageDisk } from '@nestjs/storage';
import { PRIVATE_DISK, PUBLIC_DISK } from '../src/storage/storage.config.js';
import { createTestApp } from './helpers.js';

/** Upload thẳng từ trình duyệt lên MinIO bằng presigned URL, như luồng upload ảnh thật (C5) */
describe('Storage (e2e, MinIO)', () => {
  let app: NestExpressApplication;
  let publicDisk: StorageDisk;
  let privateDisk: StorageDisk;
  const createdKeys: { disk: StorageDisk; key: string }[] = [];

  beforeAll(async () => {
    app = await createTestApp();
    publicDisk = app.get(Storage).disk(PUBLIC_DISK);
    privateDisk = app.get(Storage).disk(PRIVATE_DISK);
  });

  afterAll(async () => {
    for (const { disk, key } of createdKeys) {
      await disk.delete(key);
    }
    await app.close();
  });

  async function uploadViaSignedUrl(disk: StorageDisk, content: string) {
    const key = `e2e/${randomUUID()}.txt`;
    createdKeys.push({ disk, key });
    const body = Buffer.from(content);
    const upload = await disk.signedUpload(key, {
      contentType: 'text/plain',
      contentLength: body.length,
      expiresIn: '5m',
    });
    const res = await fetch(upload.url, {
      method: upload.method,
      headers: upload.headers,
      body,
    });
    expect(res.status).toBe(200);
    return key;
  }

  it('file ở bucket public đọc được qua URL công khai', async () => {
    const key = await uploadViaSignedUrl(publicDisk, 'ảnh listing');
    const res = await fetch(publicDisk.url(key));
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('ảnh listing');
  });

  it('file ở bucket private chỉ đọc được qua signed URL', async () => {
    const key = await uploadViaSignedUrl(privateDisk, 'giấy tờ tùy thân');

    const signed = await fetch(await privateDisk.signedUrl(key, { expiresIn: '1m' }));
    expect(signed.status).toBe(200);
    expect(await signed.text()).toBe('giấy tờ tùy thân');

    // Truy cập thẳng không có chữ ký phải bị từ chối
    const endpoint = process.env.S3_ENDPOINT!.replace(/\/$/, '');
    const direct = await fetch(`${endpoint}/${process.env.S3_PRIVATE_BUCKET}/${key}`);
    expect(direct.status).toBe(403);
  });
});
