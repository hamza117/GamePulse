import { cache } from './cache';

// In-memory rate limiting state fallback
const memoryLimits = new Map();

export async function rateLimit(identifier, limit = 100, windowMs = 60000) {
  const key = `ratelimit:${identifier}`;
  
  const redis = cache.getClient();
  
  if (redis) {
    try {
      const current = await redis.incr(key);
      if (current === 1) {
        await redis.pexpire(key, windowMs);
      }
      return current <= limit;
    } catch (e) {
      // Fallback to memory if redis fails during rate limit
    }
  }

  // Memory Fallback
  const now = Date.now();
  const record = memoryLimits.get(key);
  
  if (!record || now > record.resetTime) {
    memoryLimits.set(key, { count: 1, resetTime: now + windowMs });
    return true;
  }
  
  if (record.count < limit) {
    record.count += 1;
    return true;
  }
  
  return false;
}
