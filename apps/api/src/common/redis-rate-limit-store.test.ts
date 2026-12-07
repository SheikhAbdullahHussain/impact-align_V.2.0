import { describe, expect, it } from 'vitest';
import type { Options } from 'express-rate-limit';
import { RedisRateLimitStore, type RateLimitRedis } from './redis-rate-limit-store';

function fakeRedis(status = 'ready') {
  const hits = new Map<string, number>();
  const client = {
    status,
    failing: false,
    async eval(_script: string, _numKeys: number, ...args: (string | number)[]) {
      if (client.failing) throw new Error('redis down');
      const key = String(args[0]);
      const next = (hits.get(key) ?? 0) + 1;
      hits.set(key, next);
      return [next, Number(args[1])];
    },
    async decr(key: string) {
      const next = (hits.get(key) ?? 1) - 1;
      hits.set(key, next);
      return next;
    },
    async del(key: string) {
      return hits.delete(key) ? 1 : 0;
    },
  };
  return { client, hits };
}

function makeStore(client: RateLimitRedis | null) {
  const store = new RedisRateLimitStore(() => client, 'rl:test:');
  store.init({ windowMs: 60_000 } as Options);
  return store;
}

describe('RedisRateLimitStore', () => {
  it('counts hits per key in Redis under the prefix', async () => {
    const { client, hits } = fakeRedis();
    const store = makeStore(client);
    expect((await store.increment('1.2.3.4')).totalHits).toBe(1);
    expect((await store.increment('1.2.3.4')).totalHits).toBe(2);
    expect(hits.has('rl:test:1.2.3.4')).toBe(true);
  });

  it('shares the count between two store instances (two serverless instances)', async () => {
    const { client } = fakeRedis();
    const a = makeStore(client);
    const b = makeStore(client);
    await a.increment('ip');
    expect((await b.increment('ip')).totalHits).toBe(2);
  });

  it('decrements and resets a key', async () => {
    const { client } = fakeRedis();
    const store = makeStore(client);
    await store.increment('ip');
    await store.increment('ip');
    await store.decrement('ip');
    expect((await store.increment('ip')).totalHits).toBe(2);
    await store.resetKey('ip');
    expect((await store.increment('ip')).totalHits).toBe(1);
  });

  it('falls back to memory when Redis is not set or not ready', async () => {
    expect((await makeStore(null).increment('ip')).totalHits).toBe(1);
    const { client } = fakeRedis('connecting');
    const store = makeStore(client);
    await store.increment('ip');
    expect((await store.increment('ip')).totalHits).toBe(2);
  });

  it('falls back to memory when Redis errors, without throwing', async () => {
    const { client } = fakeRedis();
    client.failing = true;
    const store = makeStore(client);
    expect((await store.increment('ip')).totalHits).toBe(1);
    expect((await store.increment('ip')).totalHits).toBe(2);
  });
});
