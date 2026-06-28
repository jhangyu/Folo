import { index, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core"

import { entriesTable } from "./entries"
import { usersTable } from "./users"

// Tracks per-user read state for each entry
export const readStatusTable = pgTable(
  "read_status",
  {
    userId: text("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    entryId: text("entry_id")
      .notNull()
      .references(() => entriesTable.id, { onDelete: "cascade" }),
    readAt: timestamp("read_at").defaultNow().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.entryId] }),
    index("read_status_user_id_idx").on(t.userId),
    index("read_status_entry_id_idx").on(t.entryId),
  ],
)

// Push notification tokens for web / iOS / Android
export const pushTokensTable = pgTable(
  "push_tokens",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    channel: text("channel").notNull().$type<"web" | "ios" | "android">(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    index("push_tokens_user_id_idx").on(t.userId),
    index("push_tokens_channel_idx").on(t.channel),
  ],
)

export type ReadStatusSchema = typeof readStatusTable.$inferSelect
export type ReadStatusInsert = typeof readStatusTable.$inferInsert
export type PushTokenSchema = typeof pushTokensTable.$inferSelect
export type PushTokenInsert = typeof pushTokensTable.$inferInsert
