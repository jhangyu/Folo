import { index, jsonb, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core"

import { feedsTable } from "./feeds"

export interface MediaModel {
  url: string
  type: "photo" | "video"
  preview_image_url?: string
  width?: number
  height?: number
  blurhash?: string
}

export interface AttachmentsModel {
  url: string
  duration_in_seconds?: number | string
  mime_type?: string
  size_in_bytes?: number | string
  title?: string
}

export interface ExtraModel {
  links?: {
    url: string
    type: string
    content_html?: string
  }[]
  title_keyword?: string
}

export const entriesTable = pgTable(
  "entries",
  {
    id: text("id").primaryKey(),
    feedId: text("feed_id").references(() => feedsTable.id, { onDelete: "cascade" }),
    inboxHandle: text("inbox_handle"),
    title: text("title"),
    url: text("url"),
    content: text("content"),
    readabilityContent: text("source_content"),
    readabilityUpdatedAt: timestamp("readability_updated_at"),
    description: text("description"),
    guid: text("guid").notNull(),
    author: text("author"),
    authorUrl: text("author_url"),
    authorAvatar: text("author_avatar"),
    language: text("language"),
    media: jsonb("media").$type<MediaModel[]>(),
    categories: jsonb("categories").$type<string[]>(),
    attachments: jsonb("attachments").$type<AttachmentsModel[]>(),
    extra: jsonb("extra").$type<ExtraModel>(),
    sources: jsonb("sources").$type<string[]>(),
    settings: jsonb("settings").$type<Record<string, unknown>>(),
    insertedAt: timestamp("inserted_at").notNull(),
    publishedAt: timestamp("published_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    index("entries_feed_id_idx").on(t.feedId),
    index("entries_published_at_idx").on(t.publishedAt),
    index("entries_feed_id_published_at_idx").on(t.feedId, t.publishedAt),
    index("entries_inbox_handle_idx").on(t.inboxHandle),
    index("entries_guid_idx").on(t.guid),
    index("entries_inserted_at_idx").on(t.insertedAt),
    index("entries_feed_id_inserted_at_idx").on(t.feedId, t.insertedAt),
    uniqueIndex("entries_feed_guid_unique").on(t.feedId, t.guid),
  ],
)

export type EntrySchema = typeof entriesTable.$inferSelect
export type EntryInsert = typeof entriesTable.$inferInsert
