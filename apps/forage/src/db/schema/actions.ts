import { index, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core"

import { usersTable } from "./users"

export interface ActionConditionItem {
  field: string
  operator: string
  value: string
}

export interface ActionResultItem {
  webhooks?: Array<{
    url: string
    contentType?: string
    body?: string
    headers?: Record<string, string>
  }>
  rewriteRules?: Array<{
    from: string
    to: string
    type: string
  }>
  blockRules?: Array<{
    field: string
    operator: string
    value: string
  }>
  disabled?: boolean
}

export const actionsTable = pgTable(
  "actions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    // conditions is a 2D array: ActionConditionItem[][]
    conditions: jsonb("conditions").$type<ActionConditionItem[][]>(),
    result: jsonb("result").$type<ActionResultItem>(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [index("actions_user_id_idx").on(t.userId)],
)

export type ActionSchema = typeof actionsTable.$inferSelect
export type ActionInsert = typeof actionsTable.$inferInsert
