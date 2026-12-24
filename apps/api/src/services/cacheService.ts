import { env } from '../config/env.js';
import { getRedis, isRedisConnected } from '../config/redis.js';
import { logger } from '../config/logger.js';

export const cacheKeys = {
  publicStats: 'parkx:stats:public',
  lotDetail: (id: string) => `parkx:lot:${id}`,
  searchPrefix: 'parkx:search:',
  lotListPrefix: 'parkx:lots:',
  adminOverview: 'parkx:admin:overview',
};

export async function cacheGet<T>(key: string): Promise<T | null> {
  if (!isRedisConnected()) return null;
  try {
    const client = getRedis();
    if (!client) return null;
    const raw = await client.get(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch (err) {
    logger.debug({ err, key }, 'Cache get failed');
    return null;
  }
}

export async function cacheSet(key: string, value: unknown, ttlSeconds = env.CACHE_TTL_SECONDS): Promise<void> {
  if (!isRedisConnected()) return;
  try {
    const client = getRedis();
    if (!client) return;
    await client.set(key, JSON.stringify(value), 'EX', ttlSeconds);
  } catch (err) {
    logger.debug({ err, key }, 'Cache set failed');
  }
}

export async function cacheDel(...keys: string[]): Promise<void> {
  if (!isRedisConnected() || keys.length === 0) return;
  try {
    const client = getRedis();
    if (!client) return;
    await client.del(...keys);
  } catch (err) {
    logger.debug({ err, keys }, 'Cache delete failed');
  }
}

export async function cacheInvalidateByPrefix(prefix: string): Promise<void> {
  if (!isRedisConnected()) return;
  try {
    const client = getRedis();
    if (!client) return;
    let cursor = '0';
    do {
      const [nextCursor, keys] = await client.scan(cursor, 'MATCH', `${prefix}*`, 'COUNT', 100);
      cursor = nextCursor;
      if (keys.length > 0) {
        await client.del(...keys);
      }
    } while (cursor !== '0');
  } catch (err) {
    logger.debug({ err, prefix }, 'Cache prefix invalidation failed');
  }
}

export async function invalidateLotCaches(lotId?: string): Promise<void> {
  const keys = [cacheKeys.publicStats, cacheKeys.adminOverview];
  if (lotId) keys.push(cacheKeys.lotDetail(lotId));
  await Promise.all([
    cacheDel(...keys),
    cacheInvalidateByPrefix(cacheKeys.searchPrefix),
    cacheInvalidateByPrefix(cacheKeys.lotListPrefix),
  ]);
}
