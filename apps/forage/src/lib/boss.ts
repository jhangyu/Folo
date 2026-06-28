import { PgBoss } from "pg-boss"

import { env } from "../env"
import { registerFeedCrawler } from "./feed-crawler"

const boss: PgBoss = ((global as any).__pgBoss ??= new PgBoss(env.DATABASE_URL))

let started = false

export async function startBoss(): Promise<void> {
  if (started) return
  started = true
  await boss.start()
  await registerFeedCrawler()
  console.info("pg-boss job queue started")
}

export { boss }
