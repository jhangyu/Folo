import { asc, eq } from "drizzle-orm"
import { Hono } from "hono"
import { z } from "zod"

import type { ActionResultItem } from "../db"
import { actionsTable, db } from "../db"
import { generateSnowflakeId } from "../lib/id"
import type { AuthVariables } from "../middleware"
import { requireAuth } from "../middleware"

const app = new Hono<{ Variables: AuthVariables }>()

app.use("/*", requireAuth)

/** ActionFilterItem: a single condition in an automation rule */
const ActionFilterItemSchema = z.object({
  field: z.string(),
  operator: z.string(),
  value: z.string(),
})

/** ActionItem: a complete automation rule */
const ActionItemSchema = z.object({
  name: z.string(),
  conditions: z.array(z.array(ActionFilterItemSchema)).optional(),
  result: z.object({
    webhooks: z.array(z.string()).max(20).optional(),
    rewriteRules: z.array(z.unknown()).max(50).optional(),
    blockRules: z.array(z.unknown()).max(50).optional(),
    disabled: z.boolean().optional(),
  }),
})

// GET /actions — get all automation rules for the current user
app.get("/", async (c) => {
  const session = c.get("session")!
  const userId = session.user.id

  const rows = await db
    .select()
    .from(actionsTable)
    .where(eq(actionsTable.userId, userId))
    .orderBy(asc(actionsTable.createdAt))
    .execute()

  const rules = rows.map((row) => ({
    id: row.id,
    name: row.name,
    condition: row.conditions,
    result: row.result,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }))

  return c.json({ code: 0, data: { rules } })
})

// PUT /actions — full replacement: delete all existing rules then insert new ones
app.put("/", async (c) => {
  const bodySchema = z.object({
    rules: z.array(ActionItemSchema).max(100),
  })
  const body = await c.req.json().catch(() => ({}))
  const result = bodySchema.safeParse(body)
  if (!result.success) {
    return c.json({ code: 400, message: "rules array is required" }, 400)
  }

  const session = c.get("session")!
  const userId = session.user.id
  const { rules } = result.data

  await db.transaction(async (tx) => {
    // Delete all existing rules for this user
    await tx.delete(actionsTable).where(eq(actionsTable.userId, userId))

    // Insert each new rule
    if (rules.length > 0) {
      await tx.insert(actionsTable).values(
        rules.map((rule) => ({
          id: generateSnowflakeId(),
          userId,
          name: rule.name,
          conditions: rule.conditions ?? null,
          result: (rule.result ?? null) as ActionResultItem | null,
        })),
      )
    }
  })

  return c.json({ code: 0, data: null })
})

export const actionsRoute = app
