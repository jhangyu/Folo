import { and, eq } from "drizzle-orm"
import { Hono } from "hono"
import { z } from "zod"

import { collectionsTable, db } from "../db"
import type { AuthVariables } from "../middleware"
import { requireAuth } from "../middleware"

const app = new Hono<{ Variables: AuthVariables }>()

app.use("/*", requireAuth)

const getQuerySchema = z.object({ entryId: z.string() })

app.get("/", async (c) => {
  const queryResult = getQuerySchema.safeParse(c.req.query())
  if (!queryResult.success) {
    return c.json({ code: 400, message: "entryId is required" }, 400)
  }

  const userId = c.get("session")!.user.id
  const { entryId } = queryResult.data

  const rows = await db
    .select({ entryId: collectionsTable.entryId })
    .from(collectionsTable)
    .where(and(eq(collectionsTable.userId, userId), eq(collectionsTable.entryId, entryId)))
    .execute()

  return c.json({ code: 0, data: rows.length > 0 })
})

const postBodySchema = z.object({
  entryId: z.string(),
  feedId: z.string().optional(),
  view: z.number().int().min(-1).max(7).optional(),
})

app.post("/", async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const result = postBodySchema.safeParse(body)
  if (!result.success) {
    return c.json({ code: 400, message: "entryId is required" }, 400)
  }

  const userId = c.get("session")!.user.id
  const { entryId, feedId, view = 0 } = result.data

  try {
    await db
      .insert(collectionsTable)
      .values({ userId, entryId, feedId, view })
      .onConflictDoUpdate({
        target: [collectionsTable.userId, collectionsTable.entryId],
        set: { feedId, view },
      })
      .execute()
  } catch (err: any) {
    if (err?.cause?.code === "23503") {
      return c.json({ code: 404, message: "Entry not found" }, 404)
    }
    throw err
  }

  return c.json({ code: 0, data: null })
})

const deleteBodySchema = z.object({ entryId: z.string() })

app.delete("/", async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const result = deleteBodySchema.safeParse(body)
  if (!result.success) {
    return c.json({ code: 400, message: "entryId is required" }, 400)
  }

  const userId = c.get("session")!.user.id
  const { entryId } = result.data

  await db
    .delete(collectionsTable)
    .where(and(eq(collectionsTable.userId, userId), eq(collectionsTable.entryId, entryId)))
    .execute()

  return c.json({ code: 0, data: null })
})

export const collectionsRoute = app
