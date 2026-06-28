import { index, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core"

import { usersTable } from "./users"

export const listsTable = pgTable(
  "lists",
  {
    id: text("id").primaryKey(),
    ownerUserId: text("owner_user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    image: text("image"),
    view: integer("view").notNull(),
    fee: integer("fee").default(0),
    feedIds: jsonb("feed_ids").$type<string[]>(),
    subscriptionCount: integer("subscription_count").default(0),
    purchaseAmount: text("purchase_amount"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [index("lists_owner_user_id_idx").on(t.ownerUserId)],
)

export type ListSchema = typeof listsTable.$inferSelect
export type ListInsert = typeof listsTable.$inferInsert
