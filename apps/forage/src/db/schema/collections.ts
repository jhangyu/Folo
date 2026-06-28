import { index, integer, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core"

import { entriesTable } from "./entries"
import { usersTable } from "./users"

export const collectionsTable = pgTable(
  "collections",
  {
    userId: text("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    entryId: text("entry_id")
      .notNull()
      .references(() => entriesTable.id, { onDelete: "cascade" }),
    feedId: text("feed_id"),
    view: integer("view").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.entryId] }),
    index("collections_user_id_idx").on(t.userId),
    index("collections_entry_id_idx").on(t.entryId),
    index("collections_user_id_created_at_idx").on(t.userId, t.createdAt),
  ],
)

export type CollectionSchema = typeof collectionsTable.$inferSelect
export type CollectionInsert = typeof collectionsTable.$inferInsert
