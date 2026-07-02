import { PgBoss } from "pg-boss"

import { env } from "../env"

// Per-instance connection budget: DB_POOL_MAX (app pool, apps/forage/src/db/index.ts)
// + BOSS_POOL_MAX (this pg-boss pool). Keep both explicit so total connections per
// replica are predictable against Postgres `max_connections`.
const BOSS_POOL_MAX = 5

function createBoss(): PgBoss {
  const options = { connectionString: env.DATABASE_URL, max: BOSS_POOL_MAX }

  if (env.NODE_ENV !== "production") {
    // Dev-only hot-reload hack: reuse the same PgBoss instance across module reloads
    // so `pnpm dev` restarts don't leak connections/listeners. Never runs in production.
    return ((global as any).__pgBoss ??= new PgBoss(options))
  }

  return new PgBoss(options)
}

const boss: PgBoss = createBoss()

let started = false

// boss.ts owns only pg-boss lifecycle (create/start/stop). Domain workers (e.g.
// registerFeedCrawler) are registered by the app bootstrap after startBoss() resolves,
// so this module never imports domain code and stays a leaf infrastructure dependency.
export async function startBoss(): Promise<void> {
  if (started) return
  started = true
  await boss.start()
  console.info("pg-boss job queue started")
}

export async function stopBoss(): Promise<void> {
  if (!started) return
  started = false
  await boss.stop({ graceful: true })
  console.info("pg-boss job queue stopped")
}

export { boss }
