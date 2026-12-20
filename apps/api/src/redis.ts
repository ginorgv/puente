import Redis from 'ioredis';
import { env } from './env';

/**
 * Redis es opcional: si no hay REDIS_URL, la API funciona en memoria
 * (presencia y rate limit básicos no se comparten entre réplicas).
 */
export const redis: Redis | null = env.redisUrl
  ? new Redis(env.redisUrl, { maxRetriesPerRequest: 2, lazyConnect: true, enableOfflineQueue: false })
  : null;

if (redis) {
  redis.on('error', (err: Error) => console.warn('[redis]', err.message));
  redis.connect().catch((err: Error) => console.warn('[redis] no conectado:', err.message));
}

const local = new Map<string, number>();

export async function presenceSet(userId: string): Promise<void> {
  if (redis) {
    try {
      await redis.set(`online:${userId}`, '1', 'EX', 120);
      return;
    } catch {
      // fallback local
    }
  }
  local.set(`online:${userId}`, Date.now());
}

export async function presenceDel(userId: string): Promise<void> {
  if (redis) {
    try {
      await redis.del(`online:${userId}`);
      return;
    } catch {
      // fallback local
    }
  }
  local.delete(`online:${userId}`);
}

export async function isOnline(userId: string): Promise<boolean> {
  if (redis) {
    try {
      return (await redis.exists(`online:${userId}`)) === 1;
    } catch {
      // fallback local
    }
  }
  const t = local.get(`online:${userId}`);
  return !!t && Date.now() - t < 120_000;
}

/** Devuelve true si la acción está permitida (aplica un bloqueo de `seconds`). */
export async function rateLimit(key: string, seconds: number): Promise<boolean> {
  if (redis) {
    try {
      const ok = await redis.set(`rl:${key}`, '1', 'EX', seconds, 'NX');
      return ok !== null;
    } catch {
      // fallback local
    }
  }
  const last = local.get(`rl:${key}`);
  if (last && Date.now() - last < seconds * 1000) return false;
  local.set(`rl:${key}`, Date.now());
  return true;
}
