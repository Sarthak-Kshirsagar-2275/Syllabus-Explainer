import { createHash } from 'node:crypto';
import { Redis } from '@upstash/redis';
import {
  CACHE_TTL_SECONDS,
  MAX_LOCAL_RATE_ENTRIES,
  RATE_LIMIT_MAX_REQUESTS,
  RATE_LIMIT_WINDOW_SECONDS,
  REDIS_TIMEOUT_MS,
  hasRedisConfig,
} from '../config.js';
import { validateExplainPayload } from '../schemas/explain.js';

export function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export function createCacheService() {
  const redis = hasRedisConfig
    ? new Redis({
        url: process.env.UPSTASH_REDIS_REST_URL,
        token: process.env.UPSTASH_REDIS_REST_TOKEN,
      })
    : null;

  const localRateBuckets = new Map();

  async function get(cacheKey) {
    if (!redis) return null;
    try {
      const cachedRaw = await withTimeout(redis.get(cacheKey), REDIS_TIMEOUT_MS, 'Redis get');
      if (cachedRaw === null || cachedRaw === undefined) return null;
      const parsedCache = typeof cachedRaw === 'string' ? JSON.parse(cachedRaw) : cachedRaw;
      return validateExplainPayload(parsedCache);
    } catch (error) {
      console.error('Redis cache read failed:', error.message);
      return null;
    }
  }

  async function set(cacheKey, payload) {
    if (!redis) return;
    try {
      await withTimeout(
        redis.set(cacheKey, payload, { ex: CACHE_TTL_SECONDS }),
        REDIS_TIMEOUT_MS,
        'Redis set'
      );
    } catch (error) {
      console.error('Redis cache write failed:', error.message);
    }
  }

  async function checkRateLimit(clientId, now = Date.now()) {
    const ipHash = createHash('sha256').update(String(clientId || 'unknown')).digest('hex').slice(0, 16);
    const bucketWindow = Math.floor(now / (RATE_LIMIT_WINDOW_SECONDS * 1000));
    const redisKey = `rl:${ipHash}:${bucketWindow}`;

    if (redis) {
      try {
        const pipeline = redis.pipeline();
        pipeline.incr(redisKey);
        pipeline.expire(redisKey, RATE_LIMIT_WINDOW_SECONDS + 5, 'NX');
        const results = await withTimeout(pipeline.exec(), REDIS_TIMEOUT_MS, 'Redis rate limit');
        const count = Number(results?.[0]);
        if (Number.isFinite(count)) {
          return {
            allowed: count <= RATE_LIMIT_MAX_REQUESTS,
            retryAfter: RATE_LIMIT_WINDOW_SECONDS,
          };
        }
      } catch (error) {
        console.error('Redis rate limit unavailable, falling back to memory:', error.message);
      }
    }

    const entry = localRateBuckets.get(ipHash);
    if (!entry || entry.resetAt <= now) {
      if (localRateBuckets.size >= MAX_LOCAL_RATE_ENTRIES) {
        for (const [key, value] of localRateBuckets) {
          if (value.resetAt <= now) localRateBuckets.delete(key);
        }
        if (localRateBuckets.size >= MAX_LOCAL_RATE_ENTRIES) {
          const oldestKey = localRateBuckets.keys().next().value;
          if (oldestKey) localRateBuckets.delete(oldestKey);
        }
      }
      localRateBuckets.set(ipHash, {
        count: 1,
        resetAt: now + RATE_LIMIT_WINDOW_SECONDS * 1000,
      });
      return { allowed: true, retryAfter: RATE_LIMIT_WINDOW_SECONDS };
    }

    entry.count += 1;
    const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    return { allowed: entry.count <= RATE_LIMIT_MAX_REQUESTS, retryAfter };
  }

  return {
    isConfigured: Boolean(redis),
    get,
    set,
    checkRateLimit,
  };
}
