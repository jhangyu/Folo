import { sql } from "drizzle-orm"
import { migrate } from "drizzle-orm/node-postgres/migrator"

import { db } from "."

export async function migrateDatabase() {
  const result = await db.execute(
    sql`SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'users')`,
  )
  const exists = result.rows[0]?.exists
  if (exists) {
    console.info("[db] schema already exists, skipping migrations")
    return
  }
  console.info("[db] fresh database, running migrations")
  await migrate(db, { migrationsFolder: "./drizzle" })
  console.info("[db] migrations complete")
}
