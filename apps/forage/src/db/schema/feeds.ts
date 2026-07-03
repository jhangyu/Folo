import { index, integer, jsonb, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core"

import { usersTable } from "./users"

export const feedsTable = pgTable(
  "feeds",
  {
    id: text("id").primaryKey(),
    title: text("title"),
    url: text("url").notNull(),
    description: text("description"),
    image: text("image"),
    siteUrl: text("site_url"),
    ownerUserId: text("owner_user_id").references(() => usersTable.id, { onDelete: "set null" }),
    errorAt: timestamp("error_at"),
    errorMessage: text("error_message"),
    subscriptionCount: integer("subscription_count").default(0),
    updatesPerWeek: integer("updates_per_week"),
    latestEntryPublishedAt: timestamp("latest_entry_published_at"),
    tipUserIds: jsonb("tip_user_ids").$type<string[]>(),
    checkedAt: timestamp("checked_at"),
    ttl: integer("ttl"),
    etagHeader: text("etag_header"),
    lastModifiedHeader: text("last_modified_header"),
    medianPublishIntervalMinutes: integer("median_publish_interval_minutes"),
    nextCheckAt: timestamp("next_check_at"),
    errorCount: integer("error_count").default(0),
    updatedAt: timestamp("updated_at").defaultNow(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("feeds_url_idx").on(t.url),
    index("feeds_owner_user_id_idx").on(t.ownerUserId),
    index("feeds_next_check_at_idx").on(t.nextCheckAt),
  ],
)

export type FeedSchema = typeof feedsTable.$inferSelect
export type FeedInsert = typeof feedsTable.$inferInsert
