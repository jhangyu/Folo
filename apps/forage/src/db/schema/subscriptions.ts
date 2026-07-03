import { boolean, index, integer, pgTable, text, timestamp, unique } from "drizzle-orm/pg-core"

import { feedsTable } from "./feeds"
import { inboxesTable } from "./inboxes"
import { listsTable } from "./lists"
import { usersTable } from "./users"

export const subscriptionsTable = pgTable(
  "subscriptions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    feedId: text("feed_id").references(() => feedsTable.id, { onDelete: "cascade" }),
    listId: text("list_id").references(() => listsTable.id, { onDelete: "cascade" }),
    inboxId: text("inbox_id").references(() => inboxesTable.id, { onDelete: "cascade" }),
    type: text("type").notNull().$type<"feed" | "list" | "inbox">(),
    view: integer("view").notNull(),
    title: text("title"),
    category: text("category"),
    isPrivate: boolean("is_private").notNull().default(false),
    hideFromTimeline: boolean("hide_from_timeline").default(false),
    refreshIntervalMinutes: integer("refresh_interval_minutes"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    index("subscriptions_user_id_idx").on(t.userId),
    index("subscriptions_feed_id_idx").on(t.feedId),
    index("subscriptions_list_id_idx").on(t.listId),
    index("subscriptions_inbox_id_idx").on(t.inboxId),
    index("subscriptions_user_type_idx").on(t.userId, t.type),
    index("subscriptions_user_view_idx").on(t.userId, t.view),
    unique("subscriptions_user_feed_unique").on(t.userId, t.feedId),
    unique("subscriptions_user_list_unique").on(t.userId, t.listId),
  ],
)

export type SubscriptionSchema = typeof subscriptionsTable.$inferSelect
export type SubscriptionInsert = typeof subscriptionsTable.$inferInsert
