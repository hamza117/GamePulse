import Redis from 'ioredis';
import { logger } from './logger.js';

let redisClient = null;
let useMemoryFallback = true;
const memoryCache = new Map();

if (process.env.REDIS_URL) {
  try {
    redisClient = new Redis(process.env.REDIS_URL, {
      maxRetriesPerRequest: 1,
      connectTimeout: 1000,
      retryStrategy(times) {
        if (times > 2) {
          logger.warn('Redis connection failed, falling back to in-memory cache.');
          useMemoryFallback = true;
          return null;
        }
        return Math.min(times * 50, 1000);
      }
    });

    redisClient.on('error', (err) => {
      logger.warn(`Redis Error: ${err.message}`);
      useMemoryFallback = true;
    });

    redisClient.on('connect', () => {
      logger.info('Connected to Redis for Caching and Rate Limiting');
      useMemoryFallback = false;
    });
  } catch (error) {
    logger.error('Failed to initialize Redis client. Using memory fallback.');
    useMemoryFallback = true;
  }
}

export const cache = {
  async get(key) {
    try {
      if (useMemoryFallback || !redisClient) {
        const item = memoryCache.get(key);
        if (item && item.expiry > Date.now()) return item.value;
        if (item) memoryCache.delete(key);
        return null;
      }
      const data = await redisClient.get(key);
      return data ? JSON.parse(data) : null;
    } catch (err) {
      logger.error(`Cache Get Error: ${err.message}`);
      return null;
    }
  },

  async set(key, value, ttlSeconds = 3600) {
    try {
      if (!value || value.error) return; // Do not cache error responses
      if (useMemoryFallback || !redisClient) {
        memoryCache.set(key, {
          value,
          expiry: Date.now() + ttlSeconds * 1000
        });
        return;
      }
      await redisClient.setex(key, ttlSeconds, JSON.stringify(value));
    } catch (err) {
      logger.error(`Cache Set Error: ${err.message}`);
    }
  },

  async del(key) {
    try {
      if (useMemoryFallback || !redisClient) {
        memoryCache.delete(key);
        return;
      }
      await redisClient.del(key);
    } catch (err) {
      logger.error(`Cache Del Error: ${err.message}`);
    }
  },

  getClient() {
    return useMemoryFallback ? null : redisClient;
  }
};
