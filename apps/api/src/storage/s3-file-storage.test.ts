import { describe, expect, it, vi } from 'vitest';
import { parseApiEnv } from '@impactalign/config';
import { S3FileStorage, type S3Sdk } from './s3-file-storage';

const KEY = '0b1d6c2e-8f4a-4e8b-9a55-1c2d3e4f5a6b';
const OPTIONS = {
  bucket: 'evidence-test',
  region: 'auto',
  endpoint: 'https://account.r2.cloudflarestorage.com',
  accessKeyId: 'AKIA-TEST-ID',
  secretAccessKey: 'test-secret-1234567890',
};

function fakeSdk(send: ReturnType<typeof vi.fn>) {
  const configs: unknown[] = [];
  class S3Client {
    constructor(config: unknown) {
      configs.push(config);
    }
    send = send;
  }
  const command = (kind: string) =>
    class {
      readonly kind = kind;
      constructor(readonly input: Record<string, unknown>) {}
    };
  const sdk = {
    S3Client,
    PutObjectCommand: command('Put'),
    GetObjectCommand: command('Get'),
    DeleteObjectCommand: command('Delete'),
  } as unknown as S3Sdk;
  return { sdk, configs };
}

const setup = () => {
  const send = vi.fn().mockResolvedValue({});
  const { sdk, configs } = fakeSdk(send);
  const loadSdk = vi.fn().mockResolvedValue(sdk);
  return { storage: new S3FileStorage(OPTIONS, loadSdk), send, loadSdk, configs };
};

describe('S3FileStorage', () => {
  it('does not load the SDK until it is used, and loads it only once', async () => {
    const { storage, loadSdk } = setup();
    expect(loadSdk).not.toHaveBeenCalled();
    await storage.save(KEY, Buffer.from('a'));
    await storage.remove(KEY);
    expect(loadSdk).toHaveBeenCalledTimes(1);
  });

  it('saves into the configured bucket under the given key', async () => {
    const { storage, send, configs } = setup();
    const data = Buffer.from('hello');
    await storage.save(KEY, data);

    const command = send.mock.calls[0]?.[0] as { kind: string; input: Record<string, unknown> };
    expect(command.kind).toBe('Put');
    expect(command.input).toMatchObject({ Bucket: 'evidence-test', Key: KEY, Body: data });
    expect(configs[0]).toMatchObject({
      region: 'auto',
      endpoint: 'https://account.r2.cloudflarestorage.com',
    });
  });

  it('reads the bytes back, and gives null for a missing file', async () => {
    const { storage, send } = setup();
    send.mockResolvedValueOnce({
      Body: { transformToByteArray: async () => new Uint8Array([1, 2, 3]) },
    });
    expect(await storage.read(KEY)).toEqual(Buffer.from([1, 2, 3]));

    send.mockRejectedValueOnce(Object.assign(new Error('missing'), { name: 'NoSuchKey' }));
    expect(await storage.read(KEY)).toBeNull();
  });

  it('does not hide other storage errors', async () => {
    const { storage, send } = setup();
    send.mockRejectedValueOnce(Object.assign(new Error('denied'), { name: 'AccessDenied' }));
    await expect(storage.read(KEY)).rejects.toThrow('denied');
  });

  it('deletes by key', async () => {
    const { storage, send } = setup();
    await storage.remove(KEY);
    const command = send.mock.calls[0]?.[0] as { kind: string; input: Record<string, unknown> };
    expect(command.kind).toBe('Delete');
    expect(command.input).toMatchObject({ Bucket: 'evidence-test', Key: KEY });
  });

  it('refuses keys that were not made by the server, without touching the SDK', async () => {
    const { storage, loadSdk } = setup();
    for (const key of ['../secret', 'a/b', '', KEY.toUpperCase().slice(1)]) {
      await expect(storage.save(key, Buffer.from('x'))).rejects.toThrow('Invalid storage key');
      await expect(storage.read(key)).rejects.toThrow('Invalid storage key');
    }
    expect(loadSdk).not.toHaveBeenCalled();
  });
});

describe('storage environment', () => {
  const base = {
    NODE_ENV: 'test',
    API_CORS_ORIGINS: 'http://localhost:3000',
    MONGODB_URI: 'mongodb://localhost:27017/test',
    REDIS_URL: 'redis://localhost:6379',
  };

  it('uses local storage by default', () => {
    expect(parseApiEnv(base).STORAGE_DRIVER).toBe('local');
  });

  it('needs a bucket and both keys for s3', () => {
    expect(() => parseApiEnv({ ...base, STORAGE_DRIVER: 's3' })).toThrow();
    expect(() =>
      parseApiEnv({
        ...base,
        STORAGE_DRIVER: 's3',
        S3_BUCKET: 'evidence-test',
        S3_ACCESS_KEY_ID: 'AKIA-TEST-ID',
        S3_SECRET_ACCESS_KEY: 'test-secret-1234567890',
      }),
    ).not.toThrow();
  });
});
