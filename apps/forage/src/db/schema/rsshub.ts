import { index, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core"

import { usersTable } from "./users"

export const rsshubTable = pgTable(
  "rsshub",
  {
    id: text("id").primaryKey(),
    baseUrl: text("base_url").notNull(),
    accessKey: text("access_key"),
    ownerUserId: text("owner_user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    price: integer("price").notNull().default(0),
    description: text("description"),
    userLimit: integer("user_limit"),
    errorMessage: text("error_message"),
    errorAt: timestamp("error_at"),
  },
  (t) => [index("rsshub_owner_user_id_idx").on(t.ownerUserId)],
)

export const rsshubUsageTable = pgTable(
  "rsshub_usage",
  {
    id: text("id").primaryKey(),
    rsshubId: text("rsshub_id")
      .notNull()
      .references(() => rsshubTable.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
  },
  (t) => [
    index("rsshub_usage_rsshub_id_idx").on(t.rsshubId),
    index("rsshub_usage_user_id_idx").on(t.userId),
  ],
)

export type RSSHubSchema = typeof rsshubTable.$inferSelect
export type RSSHubInsert = typeof rsshubTable.$inferInsert
export type RSSHubUsageSchema = typeof rsshubUsageTable.$inferSelect
export type RSSHubUsageInsert = typeof rsshubUsageTable.$inferInsert
