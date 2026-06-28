import { createClient } from "redis"

import { env } from "../env"

type RedisClient = ReturnType<typeof createClient>

let redisClient: RedisClient | null = null

/**
 * Returns a connected Redis client, or null if REDIS_URL is not configured.
 * Connection is lazy — established on first call.
 */
export async function getRedis(): Promise<RedisClient | null> {
  if (!env.REDIS_URL) return null

  if (!redisClient) {
    redisClient = createClient({ url: env.REDIS_URL })
    redisClient.on("error", (err: Error) => {
      console.error("Redis client error:", err)
    })
    await redisClient.connect()
  }

  return redisClient
}

/**
 * Fetch a value from Redis cache. On cache miss, runs `fetcher`, stores
 * the result with the given TTL, and returns it.
 * Falls back to `fetcher` directly when Redis is unavailable.
 */
export async function getCached<T>(
  key: string,
  ttlSeconds: number,
  fetcher: () => Promise<T>,
): Promise<T> {
  const redis = await getRedis()

  if (!redis) return fetcher()

  const cached = await redis.get(key)
  if (cached !== null) return JSON.parse(cached) as T

  const result = await fetcher()
  await redis.setEx(key, ttlSeconds, JSON.stringify(result))
  return result
}

/**
 * Delete all Redis keys matching the given glob pattern.
 * Uses SCAN iterator instead of KEYS to avoid blocking the Redis event loop.
 * Keys are deleted in chunks of BATCH_SIZE to bound memory usage on large keyspaces.
 * No-op when Redis is unavailable.
 */
const BATCH_SIZE = 500

export async function invalidateCache(pattern: string): Promise<void> {
  const redis = await getRedis()
  if (!redis) return

  let batch: string[] = []
  for await (const key of redis.scanIterator({ MATCH: pattern, COUNT: 100 })) {
    batch.push(key)
    if (batch.length >= BATCH_SIZE) {
      await redis.del(batch)
      batch = []
    }
  }
  if (batch.length > 0) await redis.del(batch)
}
