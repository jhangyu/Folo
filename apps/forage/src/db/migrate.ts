import { sql } from "drizzle-orm"
import { migrate } from "drizzle-orm/node-postgres/migrator"

import { db } from "."

// One-time backfill: migrations 0001 and 0002 were applied to this dev DB
// through an out-of-band path and were never recorded in Drizzle's journal
// table (only 0000 is recorded). Without this, migrate() would try to
// re-run their DDL and fail with "already exists" errors. Hashes below are
// sha256 of the migration SQL files, matching drizzle-orm's own hashing
// (see drizzle/0001_condemned_the_enforcers.sql, 0002_harsh_morbius.sql).
// Safe no-op once the journal already has more than one row.
const BACKFILL_MIGRATIONS = [
  {
    tag: "0001_condemned_the_enforcers",
    hash: "3b7b359bf3d2257fb0a3aed3e99355902851c3c6c61d1873bb70bbe5d10a15ab",
    createdAt: 1782563593218,
  },
  {
    tag: "0002_harsh_morbius",
    hash: "cc1c3a5d9ec105fe8d76ef91605ff486056f6226e33df14b7db7e7d7d5bb84ce",
    createdAt: 1782564333910,
  },
]

async function backfillMigrationJournal() {
  await db.execute(sql`CREATE SCHEMA IF NOT EXISTS "drizzle"`)
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "drizzle"."__drizzle_migrations" (
      id SERIAL PRIMARY KEY,
      hash text NOT NULL,
      created_at bigint
    )
  `)

  const result = await db.execute(
    sql`SELECT count(*)::int AS count FROM "drizzle"."__drizzle_migrations"`,
  )
  const count = Number(result.rows[0]?.count ?? 0)
  // Only the pre-existing dev DB (fixed via out-of-band DDL) has exactly the
  // single 0000 journal row at this point. A fresh DB has 0 rows and must
  // run 0000-0002 for real; an already-backfilled/migrated DB has more rows.
  if (count !== 1) return

  console.info("[db] backfilling drizzle migration journal for 0001, 0002")
  for (const { tag, hash, createdAt } of BACKFILL_MIGRATIONS) {
    await db.execute(sql`
      INSERT INTO "drizzle"."__drizzle_migrations" ("hash", "created_at")
      SELECT ${hash}, ${createdAt}
      WHERE NOT EXISTS (
        SELECT 1 FROM "drizzle"."__drizzle_migrations" WHERE "hash" = ${hash}
      )
    `)
    console.info(`[db] backfilled journal entry for ${tag}`)
  }
}

export async function migrateDatabase() {
  await backfillMigrationJournal()
  console.info("[db] running migrations")
  await migrate(db, { migrationsFolder: "./drizzle" })
  console.info("[db] migrations complete")
}
