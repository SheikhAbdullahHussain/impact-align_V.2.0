import { MemoryStore, type IncrementResponse, type Options, type Store } from 'express-rate-limit';

/** The few Redis commands the limiter needs (ioredis satisfies this). */
export interface RateLimitRedis {
  status: string;
  eval(script: string, numKeys: number, ...args: (string | number)[]): Promise<unknown>;
  decr(key: string): Promise<number>;
  del(key: string): Promise<number>;
}

// Atomic: count the hit, start the window on the first hit, return [hits, ms until reset].
const INCREMENT_SCRIPT = `
local hits = redis.call('INCR', KEYS[1])
local ttl = redis.call('PTTL', KEYS[1])
if hits == 1 or ttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return {hits, ttl}
`;

/**
 * Shared counter in Redis so limits hold across serverless instances. If Redis is missing,
 * not ready or errors, the request is counted in memory instead: the API never goes down
 * because of the limiter.
 */
export class RedisRateLimitStore implements Store {
  localKeys = false;
  readonly prefix: string;
  private windowMs = 60_000;
  private readonly fallback = new MemoryStore();

  constructor(
    private readonly getClient: () => RateLimitRedis | null,
    prefix: string,
  ) {
    this.prefix = prefix;
  }

  init(options: Options): void {
    this.windowMs = options.windowMs;
    this.fallback.init(options);
  }

  private client(): RateLimitRedis | null {
    const client = this.getClient();
    return client && client.status === 'ready' ? client : null;
  }

  async increment(key: string): Promise<IncrementResponse> {
    const client = this.client();
    if (client) {
      try {
        const reply = (await client.eval(
          INCREMENT_SCRIPT,
          1,
          this.prefix + key,
          this.windowMs,
        )) as [number, number];
        return { totalHits: Number(reply[0]), resetTime: new Date(Date.now() + Number(reply[1])) };
      } catch {
        // fall through to the in-memory counter
      }
    }
    return this.fallback.increment(key);
  }

  async decrement(key: string): Promise<void> {
    const client = this.client();
    if (client) {
      try {
        await client.decr(this.prefix + key);
        return;
      } catch {
        // fall through
      }
    }
    this.fallback.decrement(key);
  }

  async resetKey(key: string): Promise<void> {
    const client = this.client();
    if (client) {
      try {
        await client.del(this.prefix + key);
      } catch {
        // fall through
      }
    }
    this.fallback.resetKey(key);
  }
}
