import { and, count, eq, gte, inArray, isNotNull, isNull, lt, lte } from "drizzle-orm"
import { Hono } from "hono"
import { z } from "zod"

import {
  db,
  entriesTable,
  inboxesTable,
  listsTable,
  readStatusTable,
  subscriptionsTable,
} from "../db"
import type { AuthVariables } from "../middleware"
import { requireAuth } from "../middleware"

const app = new Hono<{ Variables: AuthVariables }>()

app.use("/*", requireAuth)

// GET /reads — unread count map by feedId
const getQuerySchema = z.object({
  view: z.coerce.number().int().min(-1).max(7).optional(),
})

app.get("/", async (c) => {
  const queryResult = getQuerySchema.safeParse(c.req.query())
  if (!queryResult.success) {
    return c.json({ code: 400, message: "Invalid query parameters" }, 400)
  }

  const userId = c.get("session")!.user.id
  const { view } = queryResult.data

  const subsRows = await db
    .select({ feedId: subscriptionsTable.feedId })
    .from(subscriptionsTable)
    .where(
      and(
        eq(subscriptionsTable.userId, userId),
        eq(subscriptionsTable.type, "feed"),
        view !== undefined ? eq(subscriptionsTable.view, view) : undefined,
      ),
    )
    .execute()

  const feedIds = subsRows.map((r) => r.feedId).filter((id): id is string => id !== null)

  if (feedIds.length === 0) {
    return c.json({ code: 0, data: {} })
  }

  const unreadRows = await db
    .select({
      feedId: entriesTable.feedId,
      unreadCount: count(entriesTable.id),
    })
    .from(entriesTable)
    .leftJoin(
      readStatusTable,
      and(eq(readStatusTable.entryId, entriesTable.id), eq(readStatusTable.userId, userId)),
    )
    .where(and(inArray(entriesTable.feedId, feedIds), isNull(readStatusTable.entryId)))
    .groupBy(entriesTable.feedId)
    .execute()

  const data: Record<string, number> = {}
  for (const row of unreadRows) {
    if (row.feedId) {
      data[row.feedId] = row.unreadCount
    }
  }

  return c.json({ code: 0, data })
})

// POST /reads — mark entries as read (batched)
app.post("/", async (c) => {
  const bodySchema = z.object({
    entryId: z.string().optional(),
    entryIds: z.array(z.string()).max(500).optional(),
    isInbox: z.boolean().optional(),
    readHistories: z.array(z.string()).max(500).optional(),
  })
  const body = await c.req.json().catch(() => ({}))
  const result = bodySchema.safeParse(body)
  if (!result.success) {
    return c.json({ code: 400, message: "entryId or entryIds is required" }, 400)
  }

  const userId = c.get("session")!.user.id
  const entryIds = result.data.entryIds ?? (result.data.entryId ? [result.data.entryId] : [])

  if (entryIds.length === 0) {
    return c.json({ code: 0, data: null })
  }

  const now = new Date()
  await db
    .insert(readStatusTable)
    .values(entryIds.map((entryId) => ({ userId, entryId, readAt: now })))
    .onConflictDoNothing()
    .execute()

  return c.json({ code: 0, data: null })
})

// DELETE /reads — mark entry as unread
const deleteBodySchema = z.object({
  entryId: z.string(),
  isInbox: z.boolean().optional(),
})

app.delete("/", async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const result = deleteBodySchema.safeParse(body)
  if (!result.success) {
    return c.json({ code: 400, message: "entryId is required" }, 400)
  }

  const userId = c.get("session")!.user.id
  const { entryId } = result.data

  await db
    .delete(readStatusTable)
    .where(and(eq(readStatusTable.userId, userId), eq(readStatusTable.entryId, entryId)))
    .execute()

  return c.json({ code: 0, data: null })
})

// POST /reads/all — mark all as read with optional filters
app.post("/all", async (c) => {
  const bodySchema = z.object({
    view: z.number().int().min(-1).max(7).optional(),
    feedId: z.string().optional(),
    listId: z.string().optional(),
    inboxId: z.string().optional(),
    feedIdList: z.array(z.string()).max(100).optional(),
    startTime: z.number().optional(),
    endTime: z.number().optional(),
    excludePrivate: z.boolean().optional(),
    insertedBefore: z.number().optional(),
  })
  const body = await c.req.json().catch(() => ({}))
  const result = bodySchema.safeParse(body)
  if (!result.success) {
    return c.json({ code: 400, message: "Invalid request body" }, 400)
  }

  const userId = c.get("session")!.user.id
  const {
    view,
    feedId,
    listId,
    inboxId,
    feedIdList,
    startTime,
    endTime,
    excludePrivate,
    insertedBefore,
  } = result.data

  let entryIds: string[] = []
  const feedReadMap: Record<string, number> = {}

  if (inboxId) {
    // Inbox path: verify user owns this inbox subscription
    const inboxSub = await db
      .select({ inboxId: subscriptionsTable.inboxId })
      .from(subscriptionsTable)
      .where(
        and(
          eq(subscriptionsTable.userId, userId),
          eq(subscriptionsTable.type, "inbox"),
          eq(subscriptionsTable.inboxId, inboxId),
        ),
      )
      .execute()

    if (inboxSub.length === 0) {
      return c.json({ code: 0, data: { read: {} } })
    }

    // Get inbox handle
    const inboxRow = await db
      .select({ handle: inboxesTable.handle })
      .from(inboxesTable)
      .where(eq(inboxesTable.id, inboxId))
      .execute()

    if (inboxRow.length === 0) {
      return c.json({ code: 0, data: { read: {} } })
    }

    const { handle } = inboxRow[0]!

    // Build time-range conditions for inbox entries
    const inboxEntryConditions = [
      eq(entriesTable.inboxHandle, handle),
      ...(insertedBefore !== undefined
        ? [lt(entriesTable.insertedAt, new Date(insertedBefore * 1000))]
        : []),
      ...(startTime !== undefined
        ? [gte(entriesTable.insertedAt, new Date(startTime * 1000))]
        : []),
      ...(endTime !== undefined ? [lte(entriesTable.insertedAt, new Date(endTime * 1000))] : []),
    ]

    const entries = await db
      .select({ id: entriesTable.id })
      .from(entriesTable)
      .where(and(...inboxEntryConditions))
      .execute()

    entryIds = entries.map((e) => e.id)
  } else {
    // Feed / list path
    let feedIds: string[] = []

    if (listId) {
      // Verify user subscribes to this list
      const subCheck = await db
        .select({ id: subscriptionsTable.id })
        .from(subscriptionsTable)
        .where(
          and(
            eq(subscriptionsTable.userId, userId),
            eq(subscriptionsTable.listId, listId),
            eq(subscriptionsTable.type, "list"),
          ),
        )
        .limit(1)
        .execute()
      if (subCheck.length === 0) {
        return c.json({ code: 0, data: { read: {} } })
      }

      const listRow = await db
        .select({ feedIds: listsTable.feedIds })
        .from(listsTable)
        .where(eq(listsTable.id, listId))
        .execute()

      const rawFeedIds = listRow[0]?.feedIds ?? []
      feedIds = rawFeedIds

      // Intersect with optional feedIdList filter
      if (feedIdList && feedIdList.length > 0) {
        const feedIdSet = new Set(feedIdList)
        feedIds = feedIds.filter((id) => feedIdSet.has(id))
      }
    } else {
      // Subscription path: resolve feedIds from user's feed subscriptions
      const subConditions = [
        eq(subscriptionsTable.userId, userId),
        eq(subscriptionsTable.type, "feed"),
        isNotNull(subscriptionsTable.feedId),
        ...(view !== undefined ? [eq(subscriptionsTable.view, view)] : []),
        ...(feedId !== undefined ? [eq(subscriptionsTable.feedId, feedId)] : []),
        ...(feedIdList && feedIdList.length > 0
          ? [inArray(subscriptionsTable.feedId, feedIdList)]
          : []),
        ...(excludePrivate ? [eq(subscriptionsTable.isPrivate, false)] : []),
      ]

      const subsRows = await db
        .select({ feedId: subscriptionsTable.feedId })
        .from(subscriptionsTable)
        .where(and(...subConditions))
        .execute()

      feedIds = subsRows.map((r) => r.feedId).filter((id): id is string => id !== null)
    }

    if (feedIds.length === 0) {
      return c.json({ code: 0, data: { read: {} } })
    }

    // Build time-range conditions for feed entries
    const feedEntryConditions = [
      inArray(entriesTable.feedId, feedIds),
      ...(insertedBefore !== undefined
        ? [lt(entriesTable.insertedAt, new Date(insertedBefore * 1000))]
        : []),
      ...(startTime !== undefined
        ? [gte(entriesTable.insertedAt, new Date(startTime * 1000))]
        : []),
      ...(endTime !== undefined ? [lte(entriesTable.insertedAt, new Date(endTime * 1000))] : []),
    ]

    // Fetch entries with feedId so we can compute per-feed read counts without an extra query
    const feedEntries = await db
      .select({ id: entriesTable.id, feedId: entriesTable.feedId })
      .from(entriesTable)
      .where(and(...feedEntryConditions))
      .execute()

    entryIds = feedEntries.map((e) => e.id)

    // Accumulate per-feed counts from the fetched entries
    for (const e of feedEntries) {
      if (e.feedId) {
        feedReadMap[e.feedId] = (feedReadMap[e.feedId] ?? 0) + 1
      }
    }
  }

  // Chunk insert in batches of 1000 with onConflictDoNothing
  const now = new Date()
  const CHUNK_SIZE = 1000
  for (let i = 0; i < entryIds.length; i += CHUNK_SIZE) {
    const chunk = entryIds.slice(i, i + CHUNK_SIZE)
    await db
      .insert(readStatusTable)
      .values(chunk.map((entryId) => ({ userId, entryId, readAt: now })))
      .onConflictDoNothing()
      .execute()
  }

  // Build the final readMap: for inbox use inboxId as key; for feeds use feedReadMap
  const readMap: Record<string, number> = inboxId ? { [inboxId]: entryIds.length } : feedReadMap

  return c.json({ code: 0, data: { read: readMap } })
})

// GET /reads/total-count — total unread count for dock badge
app.get("/total-count", async (c) => {
  const userId = c.get("session")!.user.id

  const subsRows = await db
    .select({ feedId: subscriptionsTable.feedId })
    .from(subscriptionsTable)
    .where(and(eq(subscriptionsTable.userId, userId), eq(subscriptionsTable.type, "feed")))
    .execute()

  const feedIds = subsRows.map((r) => r.feedId).filter((id): id is string => id !== null)

  if (feedIds.length === 0) {
    return c.json({ code: 0, data: { count: 0 } })
  }

  const rows = await db
    .select({ total: count(entriesTable.id) })
    .from(entriesTable)
    .leftJoin(
      readStatusTable,
      and(eq(readStatusTable.entryId, entriesTable.id), eq(readStatusTable.userId, userId)),
    )
    .where(and(inArray(entriesTable.feedId, feedIds), isNull(readStatusTable.entryId)))
    .execute()

  const total = rows[0]?.total ?? 0

  return c.json({ code: 0, data: { count: total } })
})

export const readsRoute = app
