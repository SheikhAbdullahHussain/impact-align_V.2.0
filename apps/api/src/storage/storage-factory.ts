import path from 'node:path';
import type { ApiEnv } from '@impactalign/config';
import { LocalFileStorage, type FileStorage } from './file-storage';
import { S3FileStorage } from './s3-file-storage';

export function createFileStorage(env: ApiEnv): FileStorage {
  if (
    env.STORAGE_DRIVER === 's3' &&
    env.S3_BUCKET &&
    env.S3_ACCESS_KEY_ID &&
    env.S3_SECRET_ACCESS_KEY
  ) {
    return new S3FileStorage({
      bucket: env.S3_BUCKET,
      region: env.S3_REGION,
      endpoint: env.S3_ENDPOINT,
      accessKeyId: env.S3_ACCESS_KEY_ID,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY,
    });
  }
  return new LocalFileStorage(path.resolve(env.UPLOAD_DIR));
}
