import { Redis as UpstashRedis } from '@upstash/redis';
import Redis from 'ioredis';
import { env } from './env.js';

// Upstash REST Client (for HTTP API compatibility)
export const upstashRedis = env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN
  ? new UpstashRedis({
    url: env.UPSTASH_REDIS_REST_URL,
    token: env.UPSTASH_REDIS_REST_TOKEN,
  })
  : null;

// ioredis connection
let ioRedisClient: Redis | null = null;

if (env.REDIS_URL) {
  try {
    ioRedisClient = new Redis(env.REDIS_URL, {
      tls: env.REDIS_URL.includes('rediss://') || env.REDIS_URL.includes('upstash.io') ? {} : undefined,
      maxRetriesPerRequest: 3,
      retryStrategy(times) {
        if (times > 5) return null;
        return Math.min(times * 100, 2000);
      },
    });

    ioRedisClient.on('error', (err) => {
      console.warn('⚠️ [Redis TCP] Connection warning/error:', err.message);
    });

    ioRedisClient.on('connect', () => {
      console.log('✅ [Redis TCP] Connected successfully to Upstash Redis');
    });
  } catch (err) {
    console.warn('⚠️ [Redis TCP] Setup error:', err);
  }
}

/**
 * In-memory TTL fallback used only if neither Upstash REST nor TCP Redis
 * is configured or reachable, ensuring OTP & step-up verification never
 * silently drops in local or transient-outage environments.
 */
const memoryStore = new Map<string, { value: string; expiresAt?: number }>();

function memGet(key: string): string | null {
  const entry = memoryStore.get(key);
  if (!entry) return null;
  if (entry.expiresAt && Date.now() > entry.expiresAt) {
    memoryStore.delete(key);
    return null;
  }
  return entry.value;
}

function memSet(key: string, value: string, ttlSeconds?: number): void {
  memoryStore.set(key, {
    value,
    expiresAt: ttlSeconds ? Date.now() + ttlSeconds * 1000 : undefined,
  });
}

/**
 * Unified Redis helper that works across HTTP (Upstash REST) or TCP (ioredis),
 * with an automatic in-memory TTL fallback if Redis is unavailable.
 */
export const redisCache = {
  async get(key: string): Promise<string | null> {
    try {
      if (upstashRedis) {
        const val = await upstashRedis.get<string | object>(key);
        if (val !== null && val !== undefined) {
          return typeof val === 'object' ? JSON.stringify(val) : String(val);
        }
        return memGet(key);
      }
      if (ioRedisClient) {
        const val = await ioRedisClient.get(key);
        if (val !== null) return val;
        return memGet(key);
      }
    } catch (err) {
      console.error(`[Redis GET error] for key ${key}:`, err);
    }
    return memGet(key);
  },

  async set(key: string, value: string, ttlSeconds?: number): Promise<boolean> {
    try {
      if (upstashRedis) {
        if (ttlSeconds) {
          await upstashRedis.set(key, value, { ex: ttlSeconds });
        } else {
          await upstashRedis.set(key, value);
        }
        memoryStore.delete(key);
        return true;
      }
      if (ioRedisClient) {
        if (ttlSeconds) {
          await ioRedisClient.set(key, value, 'EX', ttlSeconds);
        } else {
          await ioRedisClient.set(key, value);
        }
        memoryStore.delete(key);
        return true;
      }
    } catch (err) {
      console.error(`[Redis SET error] for key ${key}:`, err);
    }
    memSet(key, value, ttlSeconds);
    return true;
  },

  async del(key: string): Promise<boolean> {
    memoryStore.delete(key);
    try {
      if (upstashRedis) {
        await upstashRedis.del(key);
        return true;
      }
      if (ioRedisClient) {
        await ioRedisClient.del(key);
        return true;
      }
    } catch (err) {
      console.error(`[Redis DEL error] for key ${key}:`, err);
    }
    return true;
  },

  async incr(key: string): Promise<number> {
    try {
      if (upstashRedis) {
        return await upstashRedis.incr(key);
      }
      if (ioRedisClient) {
        return await ioRedisClient.incr(key);
      }
    } catch (err) {
      console.error(`[Redis INCR error] for key ${key}:`, err);
    }
    return 1;
  },

  async expire(key: string, ttlSeconds: number): Promise<boolean> {
    try {
      if (upstashRedis) {
        await upstashRedis.expire(key, ttlSeconds);
        return true;
      }
      if (ioRedisClient) {
        await ioRedisClient.expire(key, ttlSeconds);
        return true;
      }
    } catch (err) {
      console.error(`[Redis EXPIRE error] for key ${key}:`, err);
    }
    return false;
  },
};
