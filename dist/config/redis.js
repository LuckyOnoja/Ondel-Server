"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.redisCache = exports.upstashRedis = void 0;
const redis_1 = require("@upstash/redis");
const ioredis_1 = __importDefault(require("ioredis"));
const env_js_1 = require("./env.js");
// Upstash REST Client (for HTTP API compatibility)
exports.upstashRedis = env_js_1.env.UPSTASH_REDIS_REST_URL && env_js_1.env.UPSTASH_REDIS_REST_TOKEN
    ? new redis_1.Redis({
        url: env_js_1.env.UPSTASH_REDIS_REST_URL,
        token: env_js_1.env.UPSTASH_REDIS_REST_TOKEN,
    })
    : null;
// ioredis connection
let ioRedisClient = null;
if (env_js_1.env.REDIS_URL) {
    try {
        ioRedisClient = new ioredis_1.default(env_js_1.env.REDIS_URL, {
            tls: env_js_1.env.REDIS_URL.includes('rediss://') || env_js_1.env.REDIS_URL.includes('upstash.io') ? {} : undefined,
            maxRetriesPerRequest: 3,
            retryStrategy(times) {
                if (times > 5)
                    return null;
                return Math.min(times * 100, 2000);
            },
        });
        ioRedisClient.on('error', (err) => {
            console.warn('⚠️ [Redis TCP] Connection warning/error:', err.message);
        });
        ioRedisClient.on('connect', () => {
            console.log('✅ [Redis TCP] Connected successfully to Upstash Redis');
        });
    }
    catch (err) {
        console.warn('⚠️ [Redis TCP] Setup error:', err);
    }
}
/**
 * In-memory TTL fallback used only if neither Upstash REST nor TCP Redis
 * is configured or reachable, ensuring OTP & step-up verification never
 * silently drops in local or transient-outage environments.
 */
const memoryStore = new Map();
function memGet(key) {
    const entry = memoryStore.get(key);
    if (!entry)
        return null;
    if (entry.expiresAt && Date.now() > entry.expiresAt) {
        memoryStore.delete(key);
        return null;
    }
    return entry.value;
}
function memSet(key, value, ttlSeconds) {
    memoryStore.set(key, {
        value,
        expiresAt: ttlSeconds ? Date.now() + ttlSeconds * 1000 : undefined,
    });
}
/**
 * Unified Redis helper that works across HTTP (Upstash REST) or TCP (ioredis),
 * with an automatic in-memory TTL fallback if Redis is unavailable.
 */
exports.redisCache = {
    async get(key) {
        try {
            if (exports.upstashRedis) {
                const val = await exports.upstashRedis.get(key);
                if (val !== null && val !== undefined) {
                    return typeof val === 'object' ? JSON.stringify(val) : String(val);
                }
                return memGet(key);
            }
            if (ioRedisClient) {
                const val = await ioRedisClient.get(key);
                if (val !== null)
                    return val;
                return memGet(key);
            }
        }
        catch (err) {
            console.error(`[Redis GET error] for key ${key}:`, err);
        }
        return memGet(key);
    },
    async set(key, value, ttlSeconds) {
        try {
            if (exports.upstashRedis) {
                if (ttlSeconds) {
                    await exports.upstashRedis.set(key, value, { ex: ttlSeconds });
                }
                else {
                    await exports.upstashRedis.set(key, value);
                }
                memoryStore.delete(key);
                return true;
            }
            if (ioRedisClient) {
                if (ttlSeconds) {
                    await ioRedisClient.set(key, value, 'EX', ttlSeconds);
                }
                else {
                    await ioRedisClient.set(key, value);
                }
                memoryStore.delete(key);
                return true;
            }
        }
        catch (err) {
            console.error(`[Redis SET error] for key ${key}:`, err);
        }
        memSet(key, value, ttlSeconds);
        return true;
    },
    async del(key) {
        memoryStore.delete(key);
        try {
            if (exports.upstashRedis) {
                await exports.upstashRedis.del(key);
                return true;
            }
            if (ioRedisClient) {
                await ioRedisClient.del(key);
                return true;
            }
        }
        catch (err) {
            console.error(`[Redis DEL error] for key ${key}:`, err);
        }
        return true;
    },
    async incr(key) {
        try {
            if (exports.upstashRedis) {
                return await exports.upstashRedis.incr(key);
            }
            if (ioRedisClient) {
                return await ioRedisClient.incr(key);
            }
        }
        catch (err) {
            console.error(`[Redis INCR error] for key ${key}:`, err);
        }
        return 1;
    },
    async expire(key, ttlSeconds) {
        try {
            if (exports.upstashRedis) {
                await exports.upstashRedis.expire(key, ttlSeconds);
                return true;
            }
            if (ioRedisClient) {
                await ioRedisClient.expire(key, ttlSeconds);
                return true;
            }
        }
        catch (err) {
            console.error(`[Redis EXPIRE error] for key ${key}:`, err);
        }
        return false;
    },
};
