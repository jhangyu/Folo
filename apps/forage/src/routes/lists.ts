import { and, desc, eq, inArray } from "drizzle-orm"
import { Hono } from "hono"
import { z } from "zod"

import type { FeedSchema, ListInsert } from "../db"
import { db, feedsTable, listsTable } from "../db"
import { generateSnowflakeId } from "../lib/id"
import type { AuthVariables } from "../middleware"
import { requireAuth } from "../middleware"

const app = new Hono<{ Variables: AuthVariables }>()

const FeedViewTypeSchema = z.number().int().min(-1).max(5)

// Apply auth to all routes
app.use("/*", requireAuth)

// GET /lists/ — get single list by ?listId=X (SDK: get route)
app.get("/", async (c) => {
  const querySchema = z.object({
    listId: z.string(),
  })
  const result = querySchema.safeParse(c.req.query())
  if (!result.success) {
    return c.json({ code: 400, message: "listId query param is required" }, 400)
  }

  const { listId } = result.data

  const rows = await db
    .select()
    .from(listsTable)
    .where(eq(listsTable.id, listId))
    .limit(1)
    .execute()

  if (rows.length === 0) {
    return c.json({ code: 404, message: "List not found" }, 404)
  }

  const list = rows[0]!
  const feedIdArr = list.feedIds ?? []

  let feeds: FeedSchema[] = []
  if (feedIdArr.length > 0) {
    feeds = await db.select().from(feedsTable).where(inArray(feedsTable.id, feedIdArr)).execute()
  }

  return c.json({ code: 0, data: { list, feeds } })
})

// GET /lists/list — list user's own lists (SDK: list route)
app.get("/list", async (c) => {
  const querySchema = z.object({
    userId: z.string().optional(),
  })
  const result = querySchema.safeParse(c.req.query())
  if (!result.success) {
    return c.json({ code: 400, message: "Invalid query parameters" }, 400)
  }

  const sessionUserId = c.get("session")!.user.id
  const targetUserId = result.data.userId ?? sessionUserId

  const lists = await db
    .select()
    .from(listsTable)
    .where(eq(listsTable.ownerUserId, targetUserId))
    .orderBy(desc(listsTable.createdAt))
    .execute()

  return c.json({ code: 0, data: lists })
})

// GET /lists/:id — get list by ID (backward compat)
app.get("/:id", async (c) => {
  const listId = c.req.param("id")

  const rows = await db
    .select()
    .from(listsTable)
    .where(eq(listsTable.id, listId))
    .limit(1)
    .execute()

  if (rows.length === 0) {
    return c.json({ code: 404, message: "List not found" }, 404)
  }

  const list = rows[0]!
  const feedIdArr = list.feedIds ?? []

  let feeds: FeedSchema[] = []
  if (feedIdArr.length > 0) {
    feeds = await db.select().from(feedsTable).where(inArray(feedsTable.id, feedIdArr)).execute()
  }

  return c.json({ code: 0, data: { list, feeds } })
})

// POST /lists — create list
app.post("/", async (c) => {
  const bodySchema = z.object({
    title: z.string(),
    description: z.string().optional(),
    image: z.string().optional(),
    view: FeedViewTypeSchema,
    fee: z.number().int().min(0),
  })
  const body = await c.req.json().catch(() => ({}))
  const result = bodySchema.safeParse(body)
  if (!result.success) {
    return c.json({ code: 400, message: "title, view and fee are required" }, 400)
  }

  const userId = c.get("session")!.user.id
  const { title, description, image, view, fee } = result.data

  const newList: ListInsert = {
    id: generateSnowflakeId(),
    ownerUserId: userId,
    title,
    description: description ?? null,
    image: image ?? null,
    view,
    fee,
    feedIds: [],
    subscriptionCount: 0,
    purchaseAmount: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  }

  const inserted = await db.insert(listsTable).values(newList).returning()
  return c.json({ code: 0, data: inserted[0] })
})

// PATCH /lists — update list
app.patch("/", async (c) => {
  const bodySchema = z.object({
    listId: z.string(),
    title: z.string().optional(),
    description: z.string().optional(),
    image: z.string().optional(),
    view: FeedViewTypeSchema.optional(),
    fee: z.number().int().min(0).optional(),
  })
  const body = await c.req.json().catch(() => ({}))
  const result = bodySchema.safeParse(body)
  if (!result.success) {
    return c.json({ code: 400, message: "listId is required" }, 400)
  }

  const userId = c.get("session")!.user.id
  const { listId, title, description, image, view, fee } = result.data

  const updates: Record<string, unknown> = { updatedAt: new Date() }
  if (title !== undefined) updates.title = title
  if (description !== undefined) updates.description = description
  if (image !== undefined) updates.image = image
  if (view !== undefined) updates.view = view
  if (fee !== undefined) updates.fee = fee

  const updated = await db
    .update(listsTable)
    .set(updates)
    .where(and(eq(listsTable.id, listId), eq(listsTable.ownerUserId, userId)))
    .returning()

  if (updated.length === 0) {
    return c.json({ code: 404, message: "List not found or not owned" }, 404)
  }

  return c.json({ code: 0, data: null })
})

// DELETE /lists — delete list
app.delete("/", async (c) => {
  const bodySchema = z.object({ listId: z.string() })
  const body = await c.req.json().catch(() => ({}))
  const result = bodySchema.safeParse(body)
  if (!result.success) {
    return c.json({ code: 400, message: "listId is required" }, 400)
  }

  const userId = c.get("session")!.user.id
  const { listId } = result.data

  const deleted = await db
    .delete(listsTable)
    .where(and(eq(listsTable.id, listId), eq(listsTable.ownerUserId, userId)))
    .returning()

  if (deleted.length === 0) {
    return c.json({ code: 404, message: "List not found or not owned" }, 404)
  }

  return c.json({ code: 0, data: null })
})

// POST /lists/feeds — add feed(s) to list
app.post("/feeds", async (c) => {
  const bodySchema = z.object({
    listId: z.string(),
    feedId: z.string().optional(),
    feedIds: z.array(z.string()).max(500).optional(),
  })
  const body = await c.req.json().catch(() => ({}))
  const result = bodySchema.safeParse(body)
  if (!result.success) {
    return c.json({ code: 400, message: "listId is required" }, 400)
  }

  const userId = c.get("session")!.user.id
  const { listId, feedId, feedIds } = result.data

  const toAdd = [...(feedId ? [feedId] : []), ...(feedIds ?? [])]
  if (toAdd.length === 0) {
    return c.json({ code: 400, message: "feedId or feedIds is required" }, 400)
  }

  // Verify ownership and read current feedIds
  const list = await db
    .select({ feedIds: listsTable.feedIds })
    .from(listsTable)
    .where(and(eq(listsTable.id, listId), eq(listsTable.ownerUserId, userId)))
    .limit(1)
    .execute()

  if (list.length === 0) {
    return c.json({ code: 404, message: "List not found or not owned" }, 404)
  }

  // Read-modify-write; dedup via Set
  const existing = list[0]!.feedIds ?? []
  const merged = [...new Set([...existing, ...toAdd])]

  await db
    .update(listsTable)
    .set({ feedIds: merged, updatedAt: new Date() })
    .where(eq(listsTable.id, listId))
    .execute()

  return c.json({ code: 0, data: merged })
})

// DELETE /lists/feeds — remove feed from list
app.delete("/feeds", async (c) => {
  const bodySchema = z.object({
    listId: z.string(),
    feedId: z.string(),
  })
  const body = await c.req.json().catch(() => ({}))
  const result = bodySchema.safeParse(body)
  if (!result.success) {
    return c.json({ code: 400, message: "listId and feedId are required" }, 400)
  }

  const userId = c.get("session")!.user.id
  const { listId, feedId } = result.data

  const list = await db
    .select({ feedIds: listsTable.feedIds })
    .from(listsTable)
    .where(and(eq(listsTable.id, listId), eq(listsTable.ownerUserId, userId)))
    .limit(1)
    .execute()

  if (list.length === 0) {
    return c.json({ code: 404, message: "List not found or not owned" }, 404)
  }

  const updated = (list[0]!.feedIds ?? []).filter((id) => id !== feedId)

  await db
    .update(listsTable)
    .set({ feedIds: updated, updatedAt: new Date() })
    .where(eq(listsTable.id, listId))
    .execute()

  return c.json({ code: 0, data: null })
})

export const listsRoute = app
