import { and, eq, inArray, isNotNull } from "drizzle-orm"
import { Hono } from "hono"
import { z } from "zod"

import { db, subscriptionsTable } from "../db"
import type { AuthVariables } from "../middleware"
import { requireAuth } from "../middleware"

const app = new Hono<{ Variables: AuthVariables }>()

app.use("/*", requireAuth)

const patchBodySchema = z.object({
  feedIdList: z.array(z.string()).max(500),
  category: z.string(),
})

app.get("/", async (c) => {
  const userId = c.get("session")!.user.id
  const viewParam = c.req.query("view")

  const viewNumber = viewParam ? Number(viewParam) : Number.NaN
  const viewCondition = !Number.isNaN(viewNumber)
    ? eq(subscriptionsTable.view, viewNumber)
    : undefined

  const rows = await db
    .selectDistinct({ category: subscriptionsTable.category })
    .from(subscriptionsTable)
    .where(
      and(
        eq(subscriptionsTable.userId, userId),
        isNotNull(subscriptionsTable.category),
        viewCondition,
      ),
    )
    .execute()

  return c.json({ code: 0, data: rows.map((r) => r.category).filter(Boolean) })
})

app.patch("/", async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const result = patchBodySchema.safeParse(body)
  if (!result.success) {
    return c.json({ code: 400, message: "feedIdList and category are required" }, 400)
  }

  const userId = c.get("session")!.user.id
  const { feedIdList, category } = result.data

  if (feedIdList.length === 0) {
    return c.json({ code: 0, data: null })
  }

  await db
    .update(subscriptionsTable)
    .set({ category, updatedAt: new Date() })
    .where(
      and(eq(subscriptionsTable.userId, userId), inArray(subscriptionsTable.feedId, feedIdList)),
    )
    .execute()

  return c.json({ code: 0, data: null })
})

const deleteBodySchema = z.object({
  feedIdList: z.array(z.string()).max(500),
  deleteSubscriptions: z.boolean(),
})

app.delete("/", async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const result = deleteBodySchema.safeParse(body)
  if (!result.success) {
    return c.json({ code: 400, message: "feedIdList and deleteSubscriptions are required" }, 400)
  }

  const userId = c.get("session")!.user.id
  const { feedIdList, deleteSubscriptions } = result.data

  if (feedIdList.length === 0) {
    return c.json({ code: 0, data: null })
  }

  const condition = and(
    eq(subscriptionsTable.userId, userId),
    inArray(subscriptionsTable.feedId, feedIdList),
  )

  if (deleteSubscriptions) {
    await db.delete(subscriptionsTable).where(condition).execute()
  } else {
    await db
      .update(subscriptionsTable)
      .set({ category: null, updatedAt: new Date() })
      .where(condition)
      .execute()
  }

  return c.json({ code: 0, data: null })
})

export const categoriesRoute = app
