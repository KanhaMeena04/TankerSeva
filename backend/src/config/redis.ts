import { Redis } from 'ioredis';
import { env } from './env.js';
import { logger } from './logger.js';

class InMemoryLockStore {
  private readonly locks = new Map<string, { value: string; expiresAt: number }>();

  public async acquireLock(key: string, value: string, ttlSeconds: number): Promise<boolean> {
    const now = Date.now();
    const existing = this.locks.get(key);
    if (existing && existing.expiresAt > now) {
      return false;
    }
    this.locks.set(key, { value, expiresAt: now + ttlSeconds * 1000 });
    return true;
  }

  public async releaseLock(key: string, value: string): Promise<void> {
    const existing = this.locks.get(key);
    if (existing && existing.value === value) {
      this.locks.delete(key);
    }
  }
}

let redisClient: Redis | null = null;
const memoryFallback = new InMemoryLockStore();

export function getRedisClient(): Redis | null {
  if (!env.REDIS_ENABLED) {
    return null;
  }
  if (!redisClient) {
    redisClient = env.REDIS_URL
      ? new Redis(env.REDIS_URL, { maxRetriesPerRequest: null, lazyConnect: true })
      : new Redis({
          host: env.REDIS_HOST,
          port: env.REDIS_PORT,
          password: env.REDIS_PASSWORD || undefined,
          maxRetriesPerRequest: null,
          lazyConnect: true,
        });

    redisClient.on('error', (err: Error) => {
      logger.warn({ err }, 'Redis client warning');
    });
  }
  return redisClient;
}

export async function acquireDistributedLock(
  key: string,
  token: string,
  ttlSeconds: number
): Promise<boolean> {
  const client = getRedisClient();
  if (client && client.status === 'ready') {
    const result = await client.set(key, token, 'EX', ttlSeconds, 'NX');
    return result === 'OK';
  }
  return memoryFallback.acquireLock(key, token, ttlSeconds);
}

export async function releaseDistributedLock(key: string, token: string): Promise<void> {
  const client = getRedisClient();
  if (client && client.status === 'ready') {
    const script =
      'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end';
    await client.eval(script, 1, key, token);
    return;
  }
  await memoryFallback.releaseLock(key, token);
}

export async function closeRedis(): Promise<void> {
  if (redisClient) {
    await redisClient.quit();
    redisClient = null;
  }
}
