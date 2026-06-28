import { drizzle } from "drizzle-orm/node-postgres"
import type { PoolConfig } from "pg"
import { Pool } from "pg"

import { env } from "../env"
import * as schema from "./schema"

// Extend PoolConfig to include pg-pool options missing from @types/pg 8.x
interface ExtendedPoolConfig extends PoolConfig {
  min?: number
  keepAlive?: boolean
  keepAliveInitialDelayMillis?: number
  connectionTimeoutMillis?: number
}

const poolConfig: ExtendedPoolConfig = {
  connectionString: env.DATABASE_URL,
  min: 2,
  max: env.DB_POOL_MAX,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10_000,
}

const pool = new Pool(poolConfig as PoolConfig)

pool.on("error", (err) => {
  console.error("Unexpected pg pool error:", err)
})

export const db = drizzle(pool, { schema })

// Re-export schema for convenience
export * from "./schema"
export * as schema from "./schema"
