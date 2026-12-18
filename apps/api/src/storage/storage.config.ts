import type { ConfigService } from '@nestjs/config';
import { S3Disk, type StorageModuleOptions } from '@nestjs/storage';
import type { Env } from '../config/env.js';

/** Ảnh listing, avatar: ai cũng đọc được qua URL công khai */
export const PUBLIC_DISK = 'public';
/** Giấy tờ tùy thân (C8): chỉ truy cập qua signed URL ngắn hạn */
export const PRIVATE_DISK = 'private';

export function createStorageOptions(
  config: ConfigService<Env, true>,
): StorageModuleOptions {
  const endpoint = config.get('S3_ENDPOINT', { infer: true });
  const publicBucket = config.get('S3_PUBLIC_BUCKET', { infer: true });
  const connection = {
    endpoint,
    region: config.get('S3_REGION', { infer: true }),
    forcePathStyle: config.get('S3_FORCE_PATH_STYLE', { infer: true }),
    credentials: {
      accessKeyId: config.get('S3_ACCESS_KEY', { infer: true }),
      secretAccessKey: config.get('S3_SECRET_KEY', { infer: true }),
    },
  };

  return {
    default: PRIVATE_DISK,
    disks: {
      [PUBLIC_DISK]: new S3Disk({
        ...connection,
        bucket: publicBucket,
        publicUrl:
          config.get('S3_PUBLIC_URL', { infer: true }) ??
          `${endpoint.replace(/\/$/, '')}/${publicBucket}`,
      }),
      [PRIVATE_DISK]: new S3Disk({
        ...connection,
        bucket: config.get('S3_PRIVATE_BUCKET', { infer: true }),
      }),
    },
  };
}
