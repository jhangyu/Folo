import { index, pgTable, text, timestamp } from "drizzle-orm/pg-core"

import { usersTable } from "./users"

export const inboxesTable = pgTable(
  "inboxes",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    handle: text("handle").notNull().unique(),
    title: text("title"),
    secret: text("secret").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [index("inboxes_user_id_idx").on(t.userId), index("inboxes_handle_idx").on(t.handle)],
)

export type InboxSchema = typeof inboxesTable.$inferSelect
export type InboxInsert = typeof inboxesTable.$inferInsert
