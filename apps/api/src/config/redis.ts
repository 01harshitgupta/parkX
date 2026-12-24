import { Redis } from 'ioredis';
import { env } from './env.js';
import { logger } from './logger.js';

let redisClient: Redis | null = null;
let redisReady = false;

export function getRedis(): Redis | null {
  if (redisClient) return redisClient;
  try {
    redisClient = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      lazyConnect: true,
      retryStrategy: (times: number) => (times > 5 ? null : Math.min(times * 500, 3000)),
    });

    redisClient.on('ready', () => {
      redisReady = true;
      logger.info('Redis connection ready');
    });

    redisClient.on('error', (err: Error) => {
      redisReady = false;
      logger.warn({ err: err.message }, 'Redis error — continuing with PostgreSQL source of truth');
    });

    redisClient.on('close', () => {
      redisReady = false;
    });
  } catch (err) {
    logger.warn({ err }, 'Redis initialization failed; caching disabled');
    redisClient = null;
  }
  return redisClient;
}

export async function connectRedis(): Promise<boolean> {
  const client = getRedis();
  if (!client) return false;
  try {
    if (client.status === 'wait') {
      await client.connect();
    }
    const pong = await client.ping();
    redisReady = pong === 'PONG';
    return redisReady;
  } catch {
    redisReady = false;
    logger.warn('Redis unavailable at startup — cache layer operating in pass-through mode');
    return false;
  }
}

export function isRedisConnected(): boolean {
  return redisReady && redisClient !== null && redisClient.status === 'ready';
}

export async function closeRedis(): Promise<void> {
  if (redisClient) {
    try {
      await redisClient.quit();
    } catch {
      redisClient.disconnect();
    }
    redisClient = null;
    redisReady = false;
  }
}
