import type { SQL } from "drizzle-orm"
import { and, count, desc, eq, gt, inArray, isNotNull, isNull, lt, sql } from "drizzle-orm"
import { Hono } from "hono"
import { stream } from "hono/streaming"
import { z } from "zod"

import {
  collectionsTable,
  db,
  entriesTable,
  feedsTable,
  inboxesTable,
  readStatusTable,
  subscriptionsTable,
  usersTable,
} from "../db"
import { decodeCursor, encodeCursor } from "../lib/cursor"
import { safeFetch } from "../lib/safe-fetch"
import type { AuthVariables } from "../middleware"
import { requireAuth } from "../middleware"

const app = new Hono<{ Variables: AuthVariables }>()

// Parse a timeline pagination cursor. Supports the new composite
// (publishedAt + id) format produced by `encodeCursor` (base64url JSON),
// while remaining backward compatible with legacy clients that still send
// a bare ISO `publishedAt` string as the cursor value.
function parseTimelineCursor(raw: string): { publishedAt: Date; id: string | null } | null {
  const composite = decodeCursor(raw)
  if (composite && !Number.isNaN(composite.publishedAt.getTime())) {
    return { publishedAt: composite.publishedAt, id: composite.id }
  }
  const legacyDate = new Date(raw)
  if (!Number.isNaN(legacyDate.getTime())) {
    return { publishedAt: legacyDate, id: null }
  }
  return null
}

// GET /entries — get single entry by ID
app.get("/", requireAuth, async (c) => {
  const querySchema = z.object({ id: z.string() })
  const result = querySchema.safeParse(c.req.query())
  if (!result.success) {
    return c.json({ code: 400, message: "id is required" }, 400)
  }

  const rows = await db
    .select()
    .from(entriesTable)
    .leftJoin(feedsTable, eq(entriesTable.feedId, feedsTable.id))
    .where(eq(entriesTable.id, result.data.id))
    .limit(1)
    .execute()

  if (rows.length === 0) {
    return c.json({ code: 0, data: null })
  }

  const { entries, feeds } = rows[0]!
  return c.json({
    code: 0,
    data: {
      entries,
      feeds: { type: "feed" as const, ...feeds },
      settings: {},
    },
  })
})

// POST /entries — list entries (timeline)
app.post("/", requireAuth, async (c) => {
  const bodySchema = z.object({
    view: z.number().int().min(-1).max(7).optional(),
    feedId: z.string().optional(),
    feedIdList: z.array(z.string()).max(100).optional(),
    read: z.boolean().optional(),
    limit: z.number().int().positive().max(200).default(50),
    publishedAfter: z.string().optional(), // ISO date cursor (exclusive upper bound)
    publishedBefore: z.string().optional(),
    isCollection: z.boolean().optional(),
    isArchived: z.boolean().optional(),
    withContent: z.boolean().optional(),
    excludePrivate: z.boolean().optional(),
    aiSort: z.boolean().optional(),
  })

  const body = await c.req.json().catch(() => ({}))
  const parsed = bodySchema.safeParse(body)
  if (!parsed.success) {
    return c.json({ code: 400, message: "Invalid request body" }, 400)
  }

  const userId = c.get("session")!.user.id
  const {
    view,
    feedId,
    feedIdList,
    read,
    limit,
    publishedAfter,
    publishedBefore,
    isCollection,
    // withContent is accepted but not used in composite format (content excluded from timeline)
    excludePrivate,
    aiSort,
  } = parsed.data

  // 1. Resolve target feed IDs / view-based filtering strategy.
  //
  // When filtering by `view` alone (no explicit feedId/feedIdList), avoid the
  // extra round-trip that used to resolve subscriptions -> feedId[] and then
  // pass that (potentially huge, for power users with thousands of
  // subscriptions) array as an IN-list. Instead, INNER JOIN subscriptionsTable
  // directly in the main query below (see `viewJoinMode`), letting the
  // planner pick the optimal strategy.
  let targetFeedIds: string[] | null = null
  let viewJoinMode = false

  if (!isCollection) {
    if (feedId) {
      targetFeedIds = [feedId]
    } else if (feedIdList && feedIdList.length > 0) {
      targetFeedIds = feedIdList
    } else if (view !== undefined && view >= 0) {
      viewJoinMode = true
    }

    if (targetFeedIds !== null && targetFeedIds.length === 0) {
      return c.json({ code: 0, data: [] })
    }
  }

  // 2. Build entry filter conditions
  const conditions: SQL[] = []

  if (isCollection) {
    // Collection mode: filter by user's collected entries via INNER JOIN
    if (view !== undefined) {
      conditions.push(eq(collectionsTable.view, view))
    }
    if (publishedAfter) {
      // publishedAfter cursor uses collectionCreatedAt in DESC order
      conditions.push(lt(collectionsTable.createdAt, new Date(publishedAfter)))
    }
    if (publishedBefore) {
      conditions.push(gt(collectionsTable.createdAt, new Date(publishedBefore)))
    }
  } else {
    conditions.push(isNotNull(entriesTable.feedId))

    if (targetFeedIds !== null) {
      conditions.push(inArray(entriesTable.feedId, targetFeedIds))
    }

    if (viewJoinMode) {
      // Filtering happens via INNER JOIN subscriptionsTable (see step 4);
      // these conditions constrain that join instead of an IN-list.
      conditions.push(
        eq(subscriptionsTable.type, "feed" as const),
        eq(subscriptionsTable.view, view!),
        ...(excludePrivate ? [eq(subscriptionsTable.isPrivate, false)] : []),
      )
    }

    // Composite (publishedAt, id) cursor — prevents silently skipping
    // entries that share the exact same publishedAt timestamp, which a
    // publishedAt-only cursor would drop. Falls back to a single-column
    // comparison for legacy clients sending a bare ISO publishedAt string.
    if (publishedAfter) {
      const parsedCursor = parseTimelineCursor(publishedAfter)
      if (parsedCursor) {
        conditions.push(
          parsedCursor.id !== null
            ? sql`(${entriesTable.publishedAt}, ${entriesTable.id}) < (${parsedCursor.publishedAt.toISOString()}::timestamptz, ${parsedCursor.id})`
            : lt(entriesTable.publishedAt, parsedCursor.publishedAt),
        )
      }
    }
    if (publishedBefore) {
      const parsedCursor = parseTimelineCursor(publishedBefore)
      if (parsedCursor) {
        conditions.push(
          parsedCursor.id !== null
            ? sql`(${entriesTable.publishedAt}, ${entriesTable.id}) > (${parsedCursor.publishedAt.toISOString()}::timestamptz, ${parsedCursor.id})`
            : gt(entriesTable.publishedAt, parsedCursor.publishedAt),
        )
      }
    }
  }

  // 3. Select columns (entry + feed + subscription + read status)
  const selectCols = {
    // entry fields
    entryId: entriesTable.id,
    entryFeedId: entriesTable.feedId,
    entryTitle: entriesTable.title,
    entryUrl: entriesTable.url,
    entryDescription: entriesTable.description,
    entryGuid: entriesTable.guid,
    entryAuthor: entriesTable.author,
    entryAuthorUrl: entriesTable.authorUrl,
    entryAuthorAvatar: entriesTable.authorAvatar,
    entryInsertedAt: entriesTable.insertedAt,
    entryPublishedAt: entriesTable.publishedAt,
    entryMedia: entriesTable.media,
    entryCategories: entriesTable.categories,
    entryAttachments: entriesTable.attachments,
    entryExtra: entriesTable.extra,
    entryLanguage: entriesTable.language,
    entrySummary: sql<string | null>`(SELECT NULL::text)`.as("entry_summary"),
    entrySources: entriesTable.sources,
    // feed fields
    feedId: feedsTable.id,
    feedUrl: feedsTable.url,
    feedTitle: feedsTable.title,
    feedDescription: feedsTable.description,
    feedSiteUrl: feedsTable.siteUrl,
    feedImage: feedsTable.image,
    feedErrorMessage: feedsTable.errorMessage,
    feedErrorAt: feedsTable.errorAt,
    feedOwnerUserId: feedsTable.ownerUserId,
    // subscription fields
    subView: subscriptionsTable.view,
    subCategory: subscriptionsTable.category,
    subTitle: subscriptionsTable.title,
    // read status
    readEntryId: readStatusTable.entryId,
    // collection created at (only selected when isCollection=true)
    ...(isCollection ? { collectionCreatedAt: collectionsTable.createdAt } : {}),
  }

  // 4. Execute query with JOINs
  const fetchLimit = limit + 1
  const readJoinCond = and(
    eq(readStatusTable.entryId, entriesTable.id),
    eq(readStatusTable.userId, userId),
  )
  const feedJoinCond = eq(entriesTable.feedId, feedsTable.id)
  const subJoinCond = and(
    eq(subscriptionsTable.feedId, entriesTable.feedId),
    eq(subscriptionsTable.userId, userId),
  )
  const collectionJoinCond = and(
    eq(collectionsTable.entryId, entriesTable.id),
    eq(collectionsTable.userId, userId),
  )

  let rows: Record<string, unknown>[]

  // In view-join mode, subscriptionsTable is joined with INNER JOIN — this is
  // the query described in the perf review: SELECT e.* FROM entries e INNER
  // JOIN subscriptions s ON s.feed_id = e.feed_id AND s.user_id = $1 WHERE
  // s.view = $2 ..., letting the planner choose the optimal strategy instead
  // of resolving feedIds client-side and passing a giant IN-list.
  const joinSubscriptions = (qb: any) =>
    viewJoinMode
      ? qb.innerJoin(subscriptionsTable, subJoinCond)
      : qb.leftJoin(subscriptionsTable, subJoinCond)

  if (isCollection) {
    // Collection mode: INNER JOIN collectionsTable, order by collection createdAt DESC
    const orderByCol = desc(collectionsTable.createdAt)
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined

    if (read === false) {
      rows = (await db
        .select(selectCols)
        .from(entriesTable)
        .innerJoin(collectionsTable, collectionJoinCond)
        .leftJoin(feedsTable, feedJoinCond)
        .leftJoin(subscriptionsTable, subJoinCond)
        .leftJoin(readStatusTable, readJoinCond)
        .where(and(whereClause, isNull(readStatusTable.entryId)))
        .orderBy(orderByCol)
        .limit(fetchLimit)
        .execute()) as any[]
    } else if (read === true) {
      rows = (await db
        .select(selectCols)
        .from(entriesTable)
        .innerJoin(collectionsTable, collectionJoinCond)
        .leftJoin(feedsTable, feedJoinCond)
        .leftJoin(subscriptionsTable, subJoinCond)
        .innerJoin(readStatusTable, readJoinCond)
        .where(whereClause)
        .orderBy(orderByCol)
        .limit(fetchLimit)
        .execute()) as any[]
    } else {
      rows = (await db
        .select(selectCols)
        .from(entriesTable)
        .innerJoin(collectionsTable, collectionJoinCond)
        .leftJoin(feedsTable, feedJoinCond)
        .leftJoin(subscriptionsTable, subJoinCond)
        .leftJoin(readStatusTable, readJoinCond)
        .where(whereClause)
        .orderBy(orderByCol)
        .limit(fetchLimit)
        .execute()) as any[]
    }
  } else if (read === false) {
    rows = (await joinSubscriptions(
      db.select(selectCols).from(entriesTable).leftJoin(feedsTable, feedJoinCond),
    )
      .leftJoin(readStatusTable, readJoinCond)
      .where(and(...conditions, isNull(readStatusTable.entryId)))
      .orderBy(desc(entriesTable.publishedAt), desc(entriesTable.id))
      .limit(fetchLimit)
      .execute()) as any[]
  } else if (read === true) {
    rows = (await joinSubscriptions(
      db.select(selectCols).from(entriesTable).leftJoin(feedsTable, feedJoinCond),
    )
      .innerJoin(readStatusTable, readJoinCond)
      .where(and(...conditions))
      .orderBy(desc(entriesTable.publishedAt), desc(entriesTable.id))
      .limit(fetchLimit)
      .execute()) as any[]
  } else {
    rows = (await joinSubscriptions(
      db.select(selectCols).from(entriesTable).leftJoin(feedsTable, feedJoinCond),
    )
      .leftJoin(readStatusTable, readJoinCond)
      .where(and(...conditions))
      .orderBy(desc(entriesTable.publishedAt), desc(entriesTable.id))
      .limit(fetchLimit)
      .execute()) as any[]
  }

  // 5. aiSort fallback: sort by insertedAt DESC (no aiScore column exists)
  if (aiSort) {
    rows.sort(
      (a: any, b: any) =>
        ((b.entryInsertedAt as Date)?.getTime() ?? 0) -
        ((a.entryInsertedAt as Date)?.getTime() ?? 0),
    )
  }

  // 6. Build paginated response
  const hasMore = rows.length > limit
  const slicedRows = hasMore ? rows.slice(0, limit) : rows
  const nextCursor =
    hasMore && slicedRows.length > 0
      ? isCollection
        ? ((slicedRows.at(-1) as any).collectionCreatedAt?.toISOString() ?? null)
        : (() => {
            const last = slicedRows.at(-1) as any
            return last?.entryPublishedAt
              ? encodeCursor({ publishedAt: last.entryPublishedAt, id: last.entryId })
              : null
          })()
      : null

  // 7. Map to composite format
  const compositeRows = slicedRows.map((row: any) => ({
    read: !!row.readEntryId,
    view: row.subView ?? 0,
    aiScore: null,
    from: row.entrySources ?? ["feed"],
    entries: {
      id: row.entryId,
      title: row.entryTitle,
      url: row.entryUrl,
      description: row.entryDescription ?? null,
      guid: row.entryGuid ?? row.entryUrl,
      author: row.entryAuthor ?? null,
      authorUrl: row.entryAuthorUrl ?? null,
      authorAvatar: row.entryAuthorAvatar ?? null,
      insertedAt: row.entryInsertedAt,
      publishedAt: row.entryPublishedAt,
      media: row.entryMedia ?? null,
      categories: row.entryCategories ?? null,
      attachments: row.entryAttachments ?? null,
      extra: row.entryExtra ?? null,
      language: row.entryLanguage ?? null,
      summary: row.entrySummary ?? null,
    },
    feeds: {
      type: "feed" as const,
      id: row.feedId ?? row.entryFeedId,
      url: row.feedUrl ?? "",
      title: row.feedTitle ?? "",
      description: row.feedDescription ?? "",
      siteUrl: row.feedSiteUrl ?? "",
      image: row.feedImage ?? null,
      errorMessage: row.feedErrorMessage ?? null,
      errorAt: row.feedErrorAt ?? null,
      ownerUserId: row.feedOwnerUserId ?? null,
    },
    ...(row.subCategory !== null || row.subTitle !== null
      ? { subscriptions: { category: row.subCategory ?? null, title: row.subTitle ?? null } }
      : {}),
    ...(isCollection
      ? { collections: { createdAt: row.collectionCreatedAt?.toISOString() ?? null } }
      : {}),
    settings: {},
  }))

  return c.json({ code: 0, data: compositeRows, ...(nextCursor ? { nextCursor } : {}) })
})

// POST /entries/preview — preview entry (public/SSR, no auth required)
app.post("/preview", async (c) => {
  const bodySchema = z.object({ id: z.string() })
  const body = await c.req.json().catch(() => ({}))
  const result = bodySchema.safeParse(body)
  if (!result.success) {
    return c.json({ code: 400, message: "id is required" }, 400)
  }

  const rows = await db
    .select()
    .from(entriesTable)
    .leftJoin(feedsTable, eq(entriesTable.feedId, feedsTable.id))
    .where(and(eq(entriesTable.id, result.data.id), isNull(entriesTable.inboxHandle)))
    .limit(1)
    .execute()

  if (rows.length === 0) {
    return c.json({ code: 0, data: null })
  }

  return c.json({ code: 0, data: rows[0] })
})

// GET /entries/readability — fetch and cache readability content for entry URL
app.get("/readability", requireAuth, async (c) => {
  const querySchema = z.object({ id: z.string() })
  const qParsed = querySchema.safeParse(c.req.query())
  if (!qParsed.success) {
    return c.json({ code: 400, message: "id is required" }, 400)
  }

  const { id } = qParsed.data
  const CACHE_TTL_MS = 24 * 60 * 60 * 1000 // 24 hours

  // 1. Fetch entry
  const rows = await db
    .select({
      id: entriesTable.id,
      url: entriesTable.url,
      readabilityContent: entriesTable.readabilityContent,
      readabilityUpdatedAt: entriesTable.readabilityUpdatedAt,
    })
    .from(entriesTable)
    .where(eq(entriesTable.id, id))
    .execute()

  const entry = rows[0]
  if (!entry) {
    return c.json({ code: 404, message: "Entry not found" }, 404)
  }

  // 2. Return cached content if fresh (within 24h)
  const now = new Date()
  const cacheExpiry = new Date(now.getTime() - CACHE_TTL_MS)
  if (
    entry.readabilityContent &&
    entry.readabilityUpdatedAt &&
    entry.readabilityUpdatedAt > cacheExpiry
  ) {
    return c.json({ code: 0, data: { content: entry.readabilityContent } })
  }

  if (!entry.url) {
    return c.json({ code: 422, message: "Entry has no URL for readability extraction" }, 422)
  }

  // 3. Fetch page HTML via safeFetch (SSRF-safe: validates every redirect hop),
  // then parse with readabilityFromHtml to avoid the package's own bare fetch().
  let readableContent: string | null = null
  try {
    const { text } = await safeFetch(entry.url, { timeoutMs: 15000 })
    const { readabilityFromHtml } = await import("@follow-app/readability")
    const parsed = readabilityFromHtml(text(), entry.url)
    readableContent = parsed?.content ?? null
  } catch (err) {
    console.error("Readability failed for", entry.url, err)
    return c.json({ code: 502, message: "Failed to fetch readability content" }, 502)
  }

  // 4. Persist to DB cache
  await db
    .update(entriesTable)
    .set({ readabilityContent: readableContent, readabilityUpdatedAt: now })
    .where(eq(entriesTable.id, id))
    .execute()

  return c.json({ code: 0, data: { content: readableContent } })
})

// POST /entries/stream — stream entry content as NDJSON (max 30 ids)
app.post("/stream", requireAuth, async (c) => {
  const bodySchema = z.object({
    ids: z.array(z.string()).max(30),
  })
  const body = await c.req.json().catch(() => ({}))
  const parsed = bodySchema.safeParse(body)
  if (!parsed.success) {
    return c.json({ code: 400, message: "ids array (max 30) is required" }, 400)
  }

  const { ids } = parsed.data

  if (ids.length === 0) {
    c.header("Content-Type", "application/x-ndjson")
    return stream(c, async () => {})
  }

  // Fetch all entries in one batch query
  const rows = await db
    .select({
      id: entriesTable.id,
      content: entriesTable.content,
      description: entriesTable.description,
    })
    .from(entriesTable)
    .where(inArray(entriesTable.id, ids))
    .execute()

  const rowMap = new Map(rows.map((r) => [r.id, r]))

  c.header("Content-Type", "application/x-ndjson")
  return stream(c, async (s) => {
    for (const id of ids) {
      const entry = rowMap.get(id)
      if (entry) {
        await s.writeln(
          JSON.stringify({
            id: entry.id,
            content: entry.content ?? "",
            description: entry.description ?? "",
          }),
        )
      } else {
        // Production behavior: silently skip non-existent IDs
      }
    }
  })
})

// GET /entries/check-new — check for new entries after a Unix epoch timestamp
app.get("/check-new", requireAuth, async (c) => {
  const querySchema = z.object({
    view: z.coerce.number().int().min(-1).max(7).optional(),
    feedId: z.string().optional(),
    feedIdList: z.string().optional(), // JSON array string or comma-separated
    read: z.coerce.boolean().optional(),
    insertedAfter: z.coerce.number(), // Unix epoch milliseconds
  })
  const qParsed = querySchema.safeParse(c.req.query())
  if (!qParsed.success) {
    return c.json({ code: 400, message: "insertedAfter is required" }, 400)
  }

  const userId = c.get("session")!.user.id
  const { view, feedId, feedIdList: feedIdListStr, insertedAfter } = qParsed.data

  const insertedAfterDate = new Date(insertedAfter) // Unix epoch milliseconds

  // Resolve target feedIds. When filtering by `view` alone (no explicit
  // feedId/feedIdList), avoid resolving subscriptions -> feedId[] and passing
  // that as a giant IN-list; instead INNER JOIN subscriptionsTable directly
  // in the query below (see `viewJoinMode`).
  let targetFeedIds: string[] | null = null
  let viewJoinMode = false

  if (feedId) {
    targetFeedIds = [feedId]
  } else if (feedIdListStr) {
    try {
      const parsed = JSON.parse(feedIdListStr)
      targetFeedIds = Array.isArray(parsed) ? (parsed as string[]) : null
    } catch {
      targetFeedIds = feedIdListStr
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    }
  } else if (view !== undefined) {
    viewJoinMode = true
  }

  if (targetFeedIds !== null && targetFeedIds.length === 0) {
    return c.json({ code: 0, data: { has_new: false, lastest_at: null, entry_id: null } })
  }

  const conditions: SQL[] = [gt(entriesTable.insertedAt, insertedAfterDate)]
  if (targetFeedIds !== null) {
    conditions.push(inArray(entriesTable.feedId, targetFeedIds))
  }
  if (viewJoinMode) {
    conditions.push(
      eq(subscriptionsTable.userId, userId),
      eq(subscriptionsTable.type, "feed" as const),
      eq(subscriptionsTable.view, view!),
    )
  }

  let checkNewQuery: any = db
    .select({ id: entriesTable.id, insertedAt: entriesTable.insertedAt })
    .from(entriesTable)
  if (viewJoinMode) {
    checkNewQuery = checkNewQuery.innerJoin(
      subscriptionsTable,
      eq(subscriptionsTable.feedId, entriesTable.feedId),
    )
  }

  const newRows = (await checkNewQuery
    .where(and(...conditions))
    .orderBy(desc(entriesTable.insertedAt))
    .limit(1)
    .execute()) as any[]

  if (newRows.length === 0) {
    return c.json({ code: 0, data: { has_new: false, lastest_at: null, entry_id: null } })
  }

  const newest = newRows[0]!
  return c.json({
    code: 0,
    data: {
      has_new: true,
      lastest_at: newest.insertedAt.toISOString(),
      entry_id: newest.id,
    },
  })
})

// POST /entries/tags/query — query entries by JSONB categories column
// ⚠️ entries.schemaOrgCategories and entries.mediaTopics do NOT exist as columns.
// Both input tag arrays are matched against entries.categories (jsonb string[]).
app.post("/tags/query", requireAuth, async (c) => {
  const bodySchema = z.object({
    tags: z.object({
      schemaOrgCategories: z.array(z.string()).max(100).optional(),
      mediaTopics: z.array(z.string()).max(100).optional(),
    }),
    match: z.string().optional(),
    limit: z.number().int().positive().max(200).default(50),
    cursor: z.string().optional(),
    feedId: z.string().optional(),
    withContent: z.boolean().optional(),
  })

  const body = await c.req.json().catch(() => ({}))
  const parsed = bodySchema.safeParse(body)
  if (!parsed.success) {
    return c.json({ code: 400, message: "Invalid request body" }, 400)
  }

  const { tags, limit, cursor, feedId, withContent } = parsed.data

  // Merge both tag arrays (both map to entries.categories)
  const allTags = [...(tags.schemaOrgCategories ?? []), ...(tags.mediaTopics ?? [])]

  if (allTags.length === 0) {
    return c.json({ code: 0, data: [] })
  }

  const conditions: SQL[] = [
    // Check if entries.categories array contains ANY of the specified tags.
    // `@>` (jsonb containment) is index-friendly with the GIN jsonb_path_ops
    // index on entries.categories (entries_categories_gin), unlike the prior
    // EXISTS + jsonb_array_elements_text predicate which forced a seq scan.
    sql`(${sql.join(
      allTags.map((t) => sql`${entriesTable.categories} @> ${JSON.stringify([t])}::jsonb`),
      sql` OR `,
    )})`,
  ]

  if (feedId) {
    conditions.push(eq(entriesTable.feedId, feedId))
  }

  // Cursor pagination (publishedAt + id composite)
  if (cursor) {
    const cursorData = decodeCursor(cursor)
    if (cursorData) {
      conditions.push(
        sql`(${entriesTable.publishedAt}, ${entriesTable.id}) < (${cursorData.publishedAt}::timestamptz, ${cursorData.id})`,
      )
    }
  }

  const selectCols = {
    id: entriesTable.id,
    feedId: entriesTable.feedId,
    title: entriesTable.title,
    url: entriesTable.url,
    description: entriesTable.description,
    categories: entriesTable.categories,
    publishedAt: entriesTable.publishedAt,
    insertedAt: entriesTable.insertedAt,
    ...(withContent ? { content: entriesTable.content } : {}),
  }

  const rows = await db
    .select(selectCols)
    .from(entriesTable)
    .where(and(...conditions))
    .orderBy(desc(entriesTable.publishedAt))
    .limit(limit + 1)
    .execute()

  const hasMore = rows.length > limit
  const pageRows = hasMore ? rows.slice(0, limit) : rows
  let nextCursor: string | null = null
  if (hasMore && pageRows.length > 0) {
    const last = pageRows.at(-1)!
    nextCursor = encodeCursor({ publishedAt: last.publishedAt, id: last.id })
  }

  return c.json({ code: 0, data: pageRows, ...(nextCursor ? { nextCursor } : {}) })
})

// GET /entries/read-histories/:id — paginated read history for entry
app.get("/read-histories/:id", requireAuth, async (c) => {
  const querySchema = z.object({
    cursor: z.string().optional(),
    page: z.coerce.number().int().positive().optional(),
    size: z.coerce.number().int().positive().max(50).default(20),
  })
  const qParsed = querySchema.safeParse(c.req.query())
  if (!qParsed.success) {
    return c.json({ code: 400, message: "Invalid query parameters" }, 400)
  }

  const entryId = c.req.param("id")
  const { cursor, page, size } = qParsed.data

  // If page is provided (and no cursor), use offset-based pagination
  if (page && !cursor) {
    const offset = (page - 1) * size

    const countRows = await db
      .select({ total: count(readStatusTable.userId) })
      .from(readStatusTable)
      .where(eq(readStatusTable.entryId, entryId))
      .execute()
    const totalCount = countRows[0]?.total ?? 0

    const readRows = await db
      .select({
        userId: readStatusTable.userId,
        readAt: readStatusTable.readAt,
        name: usersTable.name,
        handle: usersTable.handle,
        image: usersTable.image,
      })
      .from(readStatusTable)
      .leftJoin(usersTable, eq(readStatusTable.userId, usersTable.id))
      .where(eq(readStatusTable.entryId, entryId))
      .orderBy(desc(readStatusTable.readAt))
      .limit(size)
      .offset(offset)
      .execute()

    return c.json({
      code: 0,
      data: {
        users: Object.fromEntries(
          readRows.map((r) => [
            r.userId,
            { id: r.userId, name: r.name, handle: r.handle, image: r.image },
          ]),
        ),
        total: totalCount,
        entryReadHistories: {
          userIds: readRows.map((r) => r.userId),
          readCount: totalCount,
        },
      },
    })
  }

  // Decode cursor (base64url of ISO readAt timestamp)
  let cursorDate: Date | null = null
  if (cursor) {
    try {
      cursorDate = new Date(Buffer.from(cursor, "base64url").toString("utf8"))
      if (Number.isNaN(cursorDate.getTime())) cursorDate = null
    } catch {
      cursorDate = null
    }
  }

  // Total count
  const countRows = await db
    .select({ total: count(readStatusTable.userId) })
    .from(readStatusTable)
    .where(eq(readStatusTable.entryId, entryId))
    .execute()

  const totalCount = countRows[0]?.total ?? 0

  // Paginated read history with user profile
  const readConditions: SQL[] = [eq(readStatusTable.entryId, entryId)]
  if (cursorDate) {
    readConditions.push(lt(readStatusTable.readAt, cursorDate))
  }

  const readRows = await db
    .select({
      userId: readStatusTable.userId,
      readAt: readStatusTable.readAt,
      name: usersTable.name,
      handle: usersTable.handle,
      image: usersTable.image,
    })
    .from(readStatusTable)
    .leftJoin(usersTable, eq(readStatusTable.userId, usersTable.id))
    .where(and(...readConditions))
    .orderBy(desc(readStatusTable.readAt))
    .limit(size + 1)
    .execute()

  const hasMore = readRows.length > size
  const pageRows = hasMore ? readRows.slice(0, size) : readRows

  let nextCursor: string | null = null
  if (hasMore && pageRows.length > 0) {
    const lastReadAt = pageRows.at(-1)!.readAt
    nextCursor = Buffer.from(lastReadAt.toISOString()).toString("base64url")
  }

  return c.json({
    code: 0,
    data: {
      users: Object.fromEntries(
        pageRows.map((r) => [
          r.userId,
          { id: r.userId, name: r.name, handle: r.handle, image: r.image },
        ]),
      ),
      total: totalCount,
      entryReadHistories: {
        userIds: pageRows.map((r) => r.userId),
        readCount: totalCount,
      },
      nextCursor,
    },
  })
})

// GET /entries/transcription — get audio/video transcription
app.get("/transcription", requireAuth, async (c) => {
  const querySchema = z.object({ url: z.string() })
  const result = querySchema.safeParse(c.req.query())
  if (!result.success) {
    return c.json({ code: 400, message: "url is required" }, 400)
  }
  return c.json({ code: 0, data: null as null | { srt: string; duration: number } })
})

// GET /entries/inbox — get inbox entry by ID
app.get("/inbox", requireAuth, async (c) => {
  const querySchema = z.object({ id: z.string() })
  const result = querySchema.safeParse(c.req.query())
  if (!result.success) {
    return c.json({ code: 400, message: "id is required" }, 400)
  }

  const userId = c.get("session")!.user.id

  const rows = await db
    .select({ entries: entriesTable, inboxes: inboxesTable })
    .from(entriesTable)
    .innerJoin(
      inboxesTable,
      and(eq(entriesTable.inboxHandle, inboxesTable.handle), eq(inboxesTable.userId, userId)),
    )
    .where(and(eq(entriesTable.id, result.data.id), isNotNull(entriesTable.inboxHandle)))
    .limit(1)
    .execute()

  if (rows.length === 0) {
    return c.json({ code: 0, data: null })
  }

  return c.json({
    code: 0,
    data: {
      entries: rows[0]!.entries,
      feeds: rows[0]!.inboxes,
    },
  })
})

// POST /entries/inbox — list inbox entries
app.post("/inbox", requireAuth, async (c) => {
  const bodySchema = z.object({
    inboxId: z.string(),
    read: z.boolean().optional(),
    limit: z.number().int().positive().max(200).default(50),
    publishedAfter: z.string().optional(),
    publishedBefore: z.string().optional(),
  })
  const body = await c.req.json().catch(() => ({}))
  const result = bodySchema.safeParse(body)
  if (!result.success) {
    return c.json({ code: 400, message: "inboxId is required" }, 400)
  }

  const userId = c.get("session")!.user.id
  const { inboxId, limit, publishedAfter, publishedBefore } = result.data

  const inboxRows = await db
    .select()
    .from(inboxesTable)
    .where(and(eq(inboxesTable.id, inboxId), eq(inboxesTable.userId, userId)))
    .limit(1)
    .execute()

  if (inboxRows.length === 0) {
    return c.json({ code: 0, data: [] })
  }

  const inboxHandle = inboxRows[0]!.handle

  const conditions = [
    eq(entriesTable.inboxHandle, inboxHandle),
    ...(publishedAfter ? [gt(entriesTable.publishedAt, new Date(publishedAfter))] : []),
    ...(publishedBefore ? [lt(entriesTable.publishedAt, new Date(publishedBefore))] : []),
  ]

  const entries = await db
    .select()
    .from(entriesTable)
    .where(and(...conditions))
    .orderBy(desc(entriesTable.publishedAt))
    .limit(limit)
    .execute()

  return c.json({ code: 0, data: entries })
})

// DELETE /entries/inbox — delete inbox entry
app.delete("/inbox", requireAuth, async (c) => {
  const bodySchema = z.object({ entryId: z.string() })
  const body = await c.req.json().catch(() => ({}))
  const result = bodySchema.safeParse(body)
  if (!result.success) {
    return c.json({ code: 400, message: "entryId is required" }, 400)
  }

  const userId = c.get("session")!.user.id

  // Verify the entry belongs to this user's inbox before deleting
  const check = await db
    .select({ id: entriesTable.id })
    .from(entriesTable)
    .innerJoin(
      inboxesTable,
      and(eq(entriesTable.inboxHandle, inboxesTable.handle), eq(inboxesTable.userId, userId)),
    )
    .where(and(eq(entriesTable.id, result.data.entryId), isNotNull(entriesTable.inboxHandle)))
    .limit(1)
    .execute()

  // If entry exists but doesn't belong to user, skip silently
  // (idempotent delete — entry may already be deleted)
  if (check.length > 0) {
    await db.delete(entriesTable).where(eq(entriesTable.id, result.data.entryId)).execute()
  }

  return c.json({ code: 0, data: {} })
})

export const entriesRoute = app
