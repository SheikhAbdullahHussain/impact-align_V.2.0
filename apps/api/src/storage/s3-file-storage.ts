import type * as S3SdkModule from '@aws-sdk/client-s3';
import type { FileStorage } from './file-storage';

export type S3Sdk = typeof S3SdkModule;
type S3Client = S3SdkModule.S3Client;

/** Same rule as local storage: keys are server-made UUIDs, anything else is refused. */
const KEY_PATTERN = /^[a-f0-9-]{36}$/;

export interface S3StorageOptions {
  readonly bucket: string;
  readonly region: string;
  readonly endpoint?: string | undefined;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
}

interface Connection {
  readonly sdk: S3Sdk;
  readonly client: S3Client;
}

const isMissing = (err: unknown): boolean => {
  const e = err as { name?: string; $metadata?: { httpStatusCode?: number } } | null;
  return e?.name === 'NoSuchKey' || e?.$metadata?.httpStatusCode === 404;
};

/**
 * Evidence in a PRIVATE bucket (Cloudflare R2 or AWS S3). The AWS SDK is heavy, so it is imported
 * on first use, never at startup (the API must start fast on Vercel).
 */
export class S3FileStorage implements FileStorage {
  private connection: Promise<Connection> | null = null;

  constructor(
    private readonly options: S3StorageOptions,
    private readonly loadSdk: () => Promise<S3Sdk> = () => import('@aws-sdk/client-s3'),
  ) {}

  private checked(key: string): string {
    if (!KEY_PATTERN.test(key)) throw new Error('Invalid storage key');
    return key;
  }

  private connect(): Promise<Connection> {
    if (!this.connection) {
      const attempt = this.loadSdk().then((sdk) => ({
        sdk,
        client: new sdk.S3Client({
          region: this.options.region,
          ...(this.options.endpoint ? { endpoint: this.options.endpoint } : {}),
          credentials: {
            accessKeyId: this.options.accessKeyId,
            secretAccessKey: this.options.secretAccessKey,
          },
          requestChecksumCalculation: 'WHEN_REQUIRED',
          responseChecksumValidation: 'WHEN_REQUIRED',
        }),
      }));
      attempt.catch(() => {
        this.connection = null; // a failed load can be retried
      });
      this.connection = attempt;
    }
    return this.connection;
  }

  async save(key: string, data: Buffer): Promise<void> {
    const Key = this.checked(key);
    const { sdk, client } = await this.connect();
    await client.send(
      new sdk.PutObjectCommand({
        Bucket: this.options.bucket,
        Key,
        Body: data,
        ContentType: 'application/octet-stream',
      }),
    );
  }

  async read(key: string): Promise<Buffer | null> {
    const Key = this.checked(key);
    const { sdk, client } = await this.connect();
    try {
      const result = await client.send(
        new sdk.GetObjectCommand({ Bucket: this.options.bucket, Key }),
      );
      if (!result.Body) return null;
      return Buffer.from(await result.Body.transformToByteArray());
    } catch (err) {
      if (isMissing(err)) return null;
      throw err;
    }
  }

  async remove(key: string): Promise<void> {
    const Key = this.checked(key);
    const { sdk, client } = await this.connect();
    await client.send(new sdk.DeleteObjectCommand({ Bucket: this.options.bucket, Key }));
  }
}
