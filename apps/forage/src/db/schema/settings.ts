import { jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core"

import { usersTable } from "./users"

export const settingsTable = pgTable("settings", {
  userId: text("user_id")
    .primaryKey()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  appearance: jsonb("appearance").$type<Record<string, unknown>>(),
  general: jsonb("general").$type<Record<string, unknown>>(),
  ai: jsonb("ai").$type<Record<string, unknown>>(),
  appearanceUpdatedAt: timestamp("appearance_updated_at"),
  generalUpdatedAt: timestamp("general_updated_at"),
  aiUpdatedAt: timestamp("ai_updated_at"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
})

export type SettingsSchema = typeof settingsTable.$inferSelect
export type SettingsInsert = typeof settingsTable.$inferInsert
