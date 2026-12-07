import { rateLimit } from 'express-rate-limit';
import type { RequestHandler } from 'express';
import type { Redis } from 'ioredis';
import type { ApiErrorBody } from '@impactalign/types';
import { RedisRateLimitStore, type RateLimitRedis } from './redis-rate-limit-store';

let redisClient: RateLimitRedis | null = null;
let limiterCount = 0;

/** Called once at startup. Until then (and in tests) limiters count in memory. */
export function setRateLimitRedis(client: Redis | null): void {
  redisClient = client as unknown as RateLimitRedis | null;
}

/** Per-IP limiter returning the standard error envelope. Shared via Redis when available. */
export function createRateLimiter(options: { windowMs: number; limit: number }): RequestHandler {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    store: new RedisRateLimitStore(() => redisClient, `rl:${limiterCount++}:`),
    handler: (req, res) => {
      const body: ApiErrorBody = {
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many requests',
          requestId: typeof req.id === 'string' ? req.id : 'unknown',
        },
      };
      res.status(429).json(body);
    },
  });
}
