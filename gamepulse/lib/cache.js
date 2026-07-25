import Redis from 'ioredis';
import { logger } from './logger';

let redisClient = null;
let useMemoryFallback = false;
const memoryCache = new Map();

try {
  // Attempt to connect to local Redis or env Redis URL
  const redisUrl = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
  redisClient = new Redis(redisUrl, {
    maxRetriesPerRequest: 1,
    retryStrategy(times) {
      if (times > 2) {
        // Fall back to memory after 2 failures
        logger.warn('Redis connection failed, falling back to in-memory cache.');
        useMemoryFallback = true;
        return null; // Stop retrying
      }
      return Math.min(times * 50, 2000);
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

export const cache = {
  async get(key) {
    try {
      if (useMemoryFallback) {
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
      if (useMemoryFallback) {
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
      if (useMemoryFallback) {
        memoryCache.delete(key);
        return;
      }
      await redisClient.del(key);
    } catch (err) {
      logger.error(`Cache Del Error: ${err.message}`);
    }
  },
  
  // Expose raw client for rate limiting if needed
  getClient() {
    return useMemoryFallback ? null : redisClient;
  }
};
