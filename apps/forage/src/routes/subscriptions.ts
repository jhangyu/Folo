import { and, asc, eq, inArray, sql } from "drizzle-orm"
import { XMLParser } from "fast-xml-parser"
import { Hono } from "hono"
import { z } from "zod"

import type { SubscriptionInsert } from "../db"
import { db, feedsTable, listsTable, subscriptionsTable, usersTable } from "../db"
import { boss } from "../lib/boss"
import { ALLOWED_INTERVALS } from "../lib/crawl-interval"
import { scheduleFeedRefresh } from "../lib/feed-crawler"
import { generateSnowflakeId } from "../lib/id"
import { FEED_REFRESH_QUEUE } from "../lib/queues"
import { parseRSSXML } from "../lib/rss-parser"
import { safeFetch } from "../lib/safe-fetch"
import type { AuthVariables } from "../middleware"
import { requireAuth } from "../middleware"

// Splits an array into fixed-size chunks so a single OPML import can't build one giant SQL statement.
function chunkArray<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = []
  for (let i = 0; i < arr.length; i += size) chunks.push(arr.slice(i, i + size))
  return chunks
}

const IMPORT_CHUNK_SIZE = 500

const app = new Hono<{ Variables: AuthVariables }>()

const FeedViewTypeSchema = z.number().int().min(-1).max(7)

// refresh_interval_minutes must be one of the pre-defined cascade steps (or null/omitted = Auto)
const RefreshIntervalSchema = z
  .number()
  .refine((v) => (ALLOWED_INTERVALS as readonly number[]).includes(v), {
    message: `refreshIntervalMinutes must be one of: ${ALLOWED_INTERVALS.join(", ")}`,
  })

// ── OPML helpers ─────────────────────────────────────────────────────────────

interface OpmlOutline {
  "@_title"?: string
  "@_text"?: string
  "@_xmlUrl"?: string
  "@_htmlUrl"?: string
  "@_category"?: string
  "@_type"?: string
  outline?: OpmlOutline | OpmlOutline[]
}

interface ParsedOpmlSubscription {
  title: string
  url: string
  category: string | null
  siteUrl?: string
}

function flattenOpmlOutlines(
  outlines: OpmlOutline | OpmlOutline[],
  defaultCategory: string | null = null,
): ParsedOpmlSubscription[] {
  const items = Array.isArray(outlines) ? outlines : [outlines]
  const result: ParsedOpmlSubscription[] = []
  for (const item of items) {
    if (item["@_xmlUrl"]) {
      result.push({
        title: item["@_title"] ?? item["@_text"] ?? item["@_xmlUrl"],
        url: item["@_xmlUrl"],
        category: item["@_category"] ?? defaultCategory,
        siteUrl: item["@_htmlUrl"],
      })
    } else if (item.outline) {
      const folderCategory = item["@_title"] ?? item["@_text"] ?? null
      result.push(...flattenOpmlOutlines(item.outline, folderCategory))
    }
  }
  return result
}

function escapeXmlAttr(str: string): string {
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
}

const OPML_PARSER = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_" })

// Apply auth to all routes
app.use("/*", requireAuth)

// GET /subscriptions — list subscriptions
app.get("/", async (c) => {
  const querySchema = z.object({
    view: z.coerce.number().int().min(-1).max(7).optional(),
    userId: z.string().optional(),
  })
  const result = querySchema.safeParse(c.req.query())
  if (!result.success) {
    return c.json({ code: 400, message: "Invalid query parameters" }, 400)
  }

  const sessionUserId = c.get("session")!.user.id
  const targetUserId = result.data.userId ?? sessionUserId

  const conditions = [eq(subscriptionsTable.userId, targetUserId)]
  if (targetUserId !== sessionUserId) {
    conditions.push(eq(subscriptionsTable.isPrivate, false))
  }
  if (result.data.view !== undefined) {
    conditions.push(eq(subscriptionsTable.view, result.data.view))
  }

  const rows = await db
    .select()
    .from(subscriptionsTable)
    .leftJoin(feedsTable, eq(subscriptionsTable.feedId, feedsTable.id))
    .leftJoin(listsTable, eq(subscriptionsTable.listId, listsTable.id))
    .leftJoin(usersTable, eq(feedsTable.ownerUserId, usersTable.id))
    .where(and(...conditions))
    .orderBy(asc(subscriptionsTable.createdAt))
    .execute()

  const data = rows.map((row) => ({
    userId: row.subscriptions.userId,
    feedId: row.subscriptions.feedId,
    view: row.subscriptions.view,
    category: row.subscriptions.category ?? null,
    title: row.subscriptions.title ?? null,
    createdAt: row.subscriptions.createdAt,
    isPrivate: row.subscriptions.isPrivate,
    hideFromTimeline: row.subscriptions.hideFromTimeline ?? null,
    refreshIntervalMinutes: row.subscriptions.refreshIntervalMinutes ?? null,
    feeds: row.feeds
      ? {
          type: "feed" as const,
          id: row.feeds.id,
          url: row.feeds.url,
          title: row.feeds.title ?? null,
          description: row.feeds.description ?? null,
          siteUrl: row.feeds.siteUrl ?? null,
          image: row.feeds.image ?? null,
          errorMessage: row.feeds.errorMessage ?? null,
          errorAt: row.feeds.errorAt ?? null,
          ownerUserId: row.feeds.ownerUserId ?? null,
          ttl: row.feeds.ttl ?? null,
          medianPublishIntervalMinutes: row.feeds.medianPublishIntervalMinutes ?? null,
          owner: row.users
            ? {
                id: row.users.id,
                name: row.users.name,
                handle: row.users.handle,
                image: row.users.image,
                bio: row.users.bio ?? "",
                website: row.users.website ?? "",
                socialLinks: row.users.socialLinks ?? {},
              }
            : null,
        }
      : null,
  }))
  return c.json({ code: 0, data })
})

// POST /subscriptions — subscribe to feed or list
app.post("/", async (c) => {
  const bodySchema = z.object({
    url: z.string().optional(),
    feedId: z.string().optional(),
    listId: z.string().optional(),
    view: FeedViewTypeSchema,
    category: z.string().nullish(),
    isPrivate: z.boolean(),
    hideFromTimeline: z.boolean().nullish(),
    title: z.string().nullish(),
    TOTPCode: z.string().optional(),
    refreshIntervalMinutes: RefreshIntervalSchema.nullish(),
  })
  const body = await c.req.json().catch(() => ({}))
  const result = bodySchema.safeParse(body)
  if (!result.success) {
    return c.json({ code: 400, message: "Invalid request body" }, 400)
  }

  const userId = c.get("session")!.user.id
  const {
    url,
    feedId: reqFeedId,
    listId,
    view,
    category,
    isPrivate,
    hideFromTimeline,
    title,
    refreshIntervalMinutes,
  } = result.data

  const type: "feed" | "list" = listId ? "list" : "feed"
  let targetFeedId: string | null = reqFeedId ?? null
  const targetListId: string | null = listId ?? null

  // Subscribe-by-URL: upsert feed if feedId not provided
  if (type === "feed" && url && !targetFeedId) {
    const existing = await db
      .select({ id: feedsTable.id })
      .from(feedsTable)
      .where(eq(feedsTable.url, url))
      .limit(1)
      .execute()

    if (existing.length > 0 && existing[0]) {
      targetFeedId = existing[0].id
    } else {
      const newFeedId = generateSnowflakeId()

      // Fetch RSS to get feed metadata (5s cap — perf review MEDIUM: avoid blocking request)
      let feedTitle = title ?? null
      let feedDescription: string | null = null
      let feedSiteUrl: string | null = null
      // rev2 §2/§6: persist the publisher's declared TTL at creation time so it's available
      // to computeEffectiveInterval() for cold-start scheduling before the first crawl completes.
      let feedTtl: number | null = null
      try {
        const { response: rssResponse, text } = await safeFetch(url, {
          timeoutMs: 5000,
        })
        if (rssResponse.ok) {
          const xml = text()
          const parsed = parseRSSXML(xml)
          feedTitle = feedTitle || parsed.title || null
          feedDescription = parsed.description || null
          feedSiteUrl = parsed.siteUrl || null
          feedTtl = parsed.ttl || null
        }
      } catch {
        // RSS fetch failed (SSRF blocked, timeout, etc.), proceed with bare record
      }

      await db
        .insert(feedsTable)
        .values({
          id: newFeedId,
          url,
          title: feedTitle,
          description: feedDescription,
          siteUrl: feedSiteUrl,
          ttl: feedTtl,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .execute()
      targetFeedId = newFeedId
    }
  }

  if (type === "feed" && !targetFeedId) {
    return c.json({ code: 400, message: "feedId or url is required for feed subscription" }, 400)
  }
  if (type === "list" && !targetListId) {
    return c.json({ code: 400, message: "listId is required for list subscription" }, 400)
  }

  const newSub: SubscriptionInsert = {
    id: generateSnowflakeId(),
    userId,
    feedId: type === "feed" ? targetFeedId : null,
    listId: type === "list" ? targetListId : null,
    inboxId: null,
    type,
    view,
    category: category ?? null,
    isPrivate,
    hideFromTimeline: hideFromTimeline ?? false,
    title: title ?? null,
    refreshIntervalMinutes: refreshIntervalMinutes ?? null,
    createdAt: new Date(),
    updatedAt: new Date(),
  }

  // returning() (not execute()) lets us tell a genuinely new subscription apart from a
  // no-op conflict (already subscribed) -- subscriptionCount must only move on real changes.
  const insertedSubs = await db
    .insert(subscriptionsTable)
    .values(newSub)
    .onConflictDoNothing()
    .returning({ id: subscriptionsTable.id })

  // Analytics: subscriptionCount is feed-level, so only bump it for feed subscriptions that
  // actually landed a new row (onConflictDoNothing no-ops don't represent a new subscriber).
  if (insertedSubs.length > 0 && type === "feed" && targetFeedId) {
    await db
      .update(feedsTable)
      .set({
        subscriptionCount: sql`COALESCE(${feedsTable.subscriptionCount}, 0) + 1`,
        updatedAt: new Date(),
      })
      .where(eq(feedsTable.id, targetFeedId))
      .execute()
  }

  if (targetFeedId) {
    scheduleFeedRefresh(targetFeedId).catch((e) => console.error("scheduleFeedRefresh failed:", e))
  }

  // Return feed/list for client cache update
  let feed = null
  let list = null
  if (targetFeedId) {
    const f = await db
      .select()
      .from(feedsTable)
      .where(eq(feedsTable.id, targetFeedId))
      .limit(1)
      .execute()
    feed = f[0] ?? null
  }
  if (targetListId) {
    const l = await db
      .select()
      .from(listsTable)
      .where(eq(listsTable.id, targetListId))
      .limit(1)
      .execute()
    list = l[0] ?? null
  }

  return c.json({
    code: 0,
    feed: feed ? { type: "feed" as const, ...feed } : null,
    list,
    unread: targetFeedId ? { [targetFeedId]: 0 } : {},
  })
})

// PATCH /subscriptions — update subscription settings
app.patch("/", async (c) => {
  const bodySchema = z.object({
    feedId: z.string().optional(),
    listId: z.string().optional(),
    view: FeedViewTypeSchema.optional(),
    category: z.string().nullish(),
    isPrivate: z.boolean().optional(),
    hideFromTimeline: z.boolean().nullish(),
    title: z.string().nullish(),
    refreshIntervalMinutes: RefreshIntervalSchema.nullish(),
  })
  const body = await c.req.json().catch(() => ({}))
  const result = bodySchema.safeParse(body)
  if (!result.success) {
    return c.json({ code: 400, message: "Invalid request body" }, 400)
  }

  const userId = c.get("session")!.user.id
  const {
    feedId,
    listId,
    view,
    category,
    isPrivate,
    hideFromTimeline,
    title,
    refreshIntervalMinutes,
  } = result.data

  if (!feedId && !listId) {
    return c.json({ code: 400, message: "feedId or listId is required" }, 400)
  }

  const conditions = [eq(subscriptionsTable.userId, userId)]
  if (feedId) conditions.push(eq(subscriptionsTable.feedId, feedId))
  if (listId) conditions.push(eq(subscriptionsTable.listId, listId))

  const updates: Record<string, unknown> = { updatedAt: new Date() }
  if (view !== undefined) updates.view = view
  if (category !== undefined) updates.category = category
  if (isPrivate !== undefined) updates.isPrivate = isPrivate
  if (hideFromTimeline !== undefined) updates.hideFromTimeline = hideFromTimeline
  if (title !== undefined) updates.title = title
  if (refreshIntervalMinutes !== undefined) updates.refreshIntervalMinutes = refreshIntervalMinutes

  await db
    .update(subscriptionsTable)
    .set(updates)
    .where(and(...conditions))
    .execute()

  const updated = await db
    .select()
    .from(subscriptionsTable)
    .where(and(...conditions))
    .limit(1)
    .execute()

  return c.json({ code: 0, data: updated[0] ?? null })
})

// DELETE /subscriptions — unsubscribe
app.delete("/", async (c) => {
  const bodySchema = z.object({
    feedIdList: z.array(z.string()).optional(),
    listId: z.string().optional(),
  })
  const body = await c.req.json().catch(() => ({}))
  const result = bodySchema.safeParse(body)
  if (!result.success) {
    return c.json({ code: 400, message: "Invalid request body" }, 400)
  }

  const userId = c.get("session")!.user.id
  const { feedIdList, listId } = result.data

  if (!feedIdList?.length && !listId) {
    return c.json({ code: 400, message: "feedIdList or listId is required" }, 400)
  }

  const conditions = [eq(subscriptionsTable.userId, userId)]
  if (feedIdList?.length) {
    conditions.push(inArray(subscriptionsTable.feedId, feedIdList))
  }
  if (listId) {
    conditions.push(eq(subscriptionsTable.listId, listId))
  }

  // returning() tells us exactly which feed subscriptions were actually deleted (the
  // requested feedIdList/listId may include rows the user was never subscribed to),
  // so subscriptionCount only decrements for real unsubscribes.
  const deletedSubs = await db
    .delete(subscriptionsTable)
    .where(and(...conditions))
    .returning({ feedId: subscriptionsTable.feedId })

  const deletedFeedIds = [
    ...new Set(deletedSubs.map((s) => s.feedId).filter((id): id is string => !!id)),
  ]

  if (deletedFeedIds.length > 0) {
    // GREATEST(..., 0) floors the decrement at 0 -- must never go negative.
    await db
      .update(feedsTable)
      .set({
        subscriptionCount: sql`GREATEST(COALESCE(${feedsTable.subscriptionCount}, 0) - 1, 0)`,
        updatedAt: new Date(),
      })
      .where(inArray(feedsTable.id, deletedFeedIds))
      .execute()
  }

  return c.json({ code: 0, data: null })
})

// PATCH /subscriptions/batch — batch update subscriptions
app.patch("/batch", async (c) => {
  const bodySchema = z.object({
    feedIds: z.array(z.string()).max(500),
    category: z.string().nullable().optional(),
    view: FeedViewTypeSchema,
  })
  const body = await c.req.json().catch(() => ({}))
  const result = bodySchema.safeParse(body)
  if (!result.success) {
    return c.json({ code: 400, message: "Invalid request body" }, 400)
  }

  const userId = c.get("session")!.user.id
  const { feedIds, category, view } = result.data

  if (feedIds.length === 0) {
    return c.json({ code: 0, data: null })
  }

  const updates: Record<string, unknown> = { view, updatedAt: new Date() }
  if (category !== undefined) updates.category = category

  await db
    .update(subscriptionsTable)
    .set(updates)
    .where(and(eq(subscriptionsTable.userId, userId), inArray(subscriptionsTable.feedId, feedIds)))
    .execute()

  return c.json({ code: 0, data: null })
})

// POST /subscriptions/parse-opml — parse OPML from raw ArrayBuffer (no DB write)
app.post("/parse-opml", async (c) => {
  let buffer: ArrayBuffer
  try {
    buffer = await c.req.arrayBuffer()
  } catch {
    return c.json({ code: 400, message: "Failed to read request body" }, 400)
  }

  if (buffer.byteLength === 0) {
    return c.json({ code: 400, message: "Empty OPML body" }, 400)
  }

  const xml = new TextDecoder("utf-8").decode(buffer)

  let parsedXml: unknown
  try {
    parsedXml = OPML_PARSER.parse(xml)
  } catch {
    return c.json({ code: 400, message: "Invalid XML in OPML body" }, 400)
  }

  const opmlBody = (parsedXml as any)?.opml?.body
  if (!opmlBody) {
    return c.json({ code: 400, message: "Invalid OPML: missing <body> element" }, 400)
  }

  const outlines = opmlBody.outline
  if (!outlines) {
    return c.json({ code: 0, data: { subscriptions: [], remaining: 0 } })
  }

  const subscriptions = flattenOpmlOutlines(outlines)

  return c.json({ code: 0, data: { subscriptions } })
})

// POST /subscriptions/import — import from FormData (file: Blob + items: JSON string of URLs)
app.post("/import", async (c) => {
  const userId = c.get("session")!.user.id

  let formData: FormData
  try {
    formData = await c.req.formData()
  } catch {
    return c.json({ code: 400, message: "Failed to parse FormData" }, 400)
  }

  const fileField = formData.get("file")
  if (!fileField || typeof fileField === "string") {
    return c.json({ code: 400, message: "file field (Blob) is required" }, 400)
  }

  const xml = await (fileField as File).text()

  let allSubs: ParsedOpmlSubscription[]
  try {
    const parsed = OPML_PARSER.parse(xml)
    const body = (parsed as any)?.opml?.body
    allSubs = body?.outline ? flattenOpmlOutlines(body.outline) : []
  } catch {
    return c.json({ code: 400, message: "Invalid OPML XML" }, 400)
  }

  // Parse selected URLs (if provided, only import those)
  let selectedUrls: Set<string> | null = null
  const itemsField = formData.get("items")
  if (itemsField && typeof itemsField === "string") {
    try {
      const parsed = JSON.parse(itemsField)
      if (Array.isArray(parsed)) selectedUrls = new Set(parsed as string[])
    } catch {
      return c.json({ code: 400, message: "items must be a valid JSON array of URLs" }, 400)
    }
  }

  const toImport = selectedUrls ? allSubs.filter((s) => selectedUrls!.has(s.url)) : allSubs

  // GOTCHA: drizzle inArray() throws on empty arrays -- guard the zero-feed OPML case up front.
  if (toImport.length === 0) {
    return c.json({
      code: 0,
      data: { successfulItems: [], conflictItems: [], parsedErrorItems: [] },
    })
  }

  // Dedupe by URL within this OPML payload (last occurrence wins) so batched statements never
  // attempt to insert/select the same URL twice.
  const subsByUrl = new Map<string, ParsedOpmlSubscription>()
  for (const sub of toImport) subsByUrl.set(sub.url, sub)
  const uniqueSubs = [...subsByUrl.values()]

  let successfulItems: string[] = []
  let conflictItems: string[] = []
  let parsedErrorItems: string[] = []
  let newlyImportedFeedIds: string[] = []

  try {
    await db.transaction(async (tx) => {
      const localSuccessful: string[] = []
      const localConflict: string[] = []
      const localParsedError: string[] = []
      const localNewFeedIds: string[] = []

      // 1. Bulk-insert feed rows for URLs we've never seen. DO NOTHING on conflict -- an OPML
      // import from one user must never overwrite the shared feeds row (title, etc.) that other
      // subscribers already see; per-user naming lives on subscriptions.title instead.
      for (const batch of chunkArray(uniqueSubs, IMPORT_CHUNK_SIZE)) {
        await tx
          .insert(feedsTable)
          .values(
            batch.map((sub) => ({
              id: generateSnowflakeId(),
              url: sub.url,
              title: sub.title,
              siteUrl: sub.siteUrl ?? null,
            })),
          )
          .onConflictDoNothing({ target: feedsTable.url })
          .execute()
      }

      // 2. Resolve feed ids for every imported URL. onConflictDoNothing doesn't return the rows
      // that already existed, so we re-select by URL to get the full id set (new + pre-existing).
      const feedIdByUrl = new Map<string, string>()
      const urls = uniqueSubs.map((s) => s.url)
      for (const batch of chunkArray(urls, IMPORT_CHUNK_SIZE)) {
        if (batch.length === 0) continue
        const rows = await tx
          .select({ id: feedsTable.id, url: feedsTable.url })
          .from(feedsTable)
          .where(inArray(feedsTable.url, batch))
          .execute()
        for (const row of rows) feedIdByUrl.set(row.url, row.id)
      }

      const allFeedIds = [...new Set(feedIdByUrl.values())]
      if (allFeedIds.length === 0) {
        localParsedError.push(...uniqueSubs.map((s) => s.url))
      } else {
        // 3. One batched lookup of this user's existing subscriptions among the resolved feed
        // ids, instead of a per-item select-then-insert (which races under concurrent imports).
        const existingFeedIds = new Set<string>()
        for (const batch of chunkArray(allFeedIds, IMPORT_CHUNK_SIZE)) {
          const rows = await tx
            .select({ feedId: subscriptionsTable.feedId })
            .from(subscriptionsTable)
            .where(
              and(eq(subscriptionsTable.userId, userId), inArray(subscriptionsTable.feedId, batch)),
            )
            .execute()
          for (const row of rows) if (row.feedId) existingFeedIds.add(row.feedId)
        }

        // 4. Classify each outline and build the batched subscription insert. Store the OPML
        // outline title per-user on subscriptions.title; category maps to subscription.category.
        const newSubs: SubscriptionInsert[] = []
        for (const sub of uniqueSubs) {
          const feedId = feedIdByUrl.get(sub.url)
          if (!feedId) {
            localParsedError.push(sub.url)
            continue
          }
          if (existingFeedIds.has(feedId)) {
            localConflict.push(sub.url)
            continue
          }
          newSubs.push({
            id: generateSnowflakeId(),
            userId,
            feedId,
            type: "feed",
            view: 0,
            category: sub.category || null,
            title: sub.title || null,
            isPrivate: false,
          })
          localNewFeedIds.push(feedId)
          localSuccessful.push(sub.url)
        }

        // returning() (not execute()) tells us exactly which rows actually landed --
        // onConflictDoNothing can still no-op a row here under a racing concurrent import.
        const actuallyInsertedFeedIds: string[] = []
        for (const batch of chunkArray(newSubs, IMPORT_CHUNK_SIZE)) {
          if (batch.length === 0) continue
          const inserted = await tx
            .insert(subscriptionsTable)
            .values(batch)
            .onConflictDoNothing()
            .returning({ feedId: subscriptionsTable.feedId })
          for (const row of inserted) if (row.feedId) actuallyInsertedFeedIds.push(row.feedId)
        }

        // Analytics: bump subscriptionCount for every feed that gained a genuinely new
        // subscriber via this import. Count per feedId (defensive) even though feedIdByUrl
        // is 1:1 (feeds.url is unique), so duplicates shouldn't occur in practice.
        if (actuallyInsertedFeedIds.length > 0) {
          const incrementByFeedId = new Map<string, number>()
          for (const feedId of actuallyInsertedFeedIds) {
            incrementByFeedId.set(feedId, (incrementByFeedId.get(feedId) ?? 0) + 1)
          }
          const incrementByOne = [...incrementByFeedId.entries()]
            .filter(([, count]) => count === 1)
            .map(([feedId]) => feedId)
          if (incrementByOne.length > 0) {
            await tx
              .update(feedsTable)
              .set({
                subscriptionCount: sql`COALESCE(${feedsTable.subscriptionCount}, 0) + 1`,
                updatedAt: new Date(),
              })
              .where(inArray(feedsTable.id, incrementByOne))
              .execute()
          }
          for (const [feedId, count] of incrementByFeedId) {
            if (count === 1) continue
            await tx
              .update(feedsTable)
              .set({
                subscriptionCount: sql`COALESCE(${feedsTable.subscriptionCount}, 0) + ${count}`,
                updatedAt: new Date(),
              })
              .where(eq(feedsTable.id, feedId))
              .execute()
          }
        }
      }

      successfulItems = localSuccessful
      conflictItems = localConflict
      parsedErrorItems = localParsedError
      newlyImportedFeedIds = localNewFeedIds
    })
  } catch (err) {
    console.error("OPML import transaction failed:", err)
    // Whole batch rolled back -- report every requested URL as failed rather than guessing which
    // ones landed, keeping the response shape identical to the per-item error path.
    return c.json({
      code: 0,
      data: {
        successfulItems: [],
        conflictItems: [],
        parsedErrorItems: uniqueSubs.map((s) => s.url),
      },
    })
  }

  // CRITICAL fix: schedule a refresh for every newly-imported feed after the transaction commits,
  // mirroring the batch-enqueue pattern used by the feed-refresh-all cron (feed-crawler.ts).
  if (newlyImportedFeedIds.length > 0) {
    await boss
      .insert(
        FEED_REFRESH_QUEUE,
        newlyImportedFeedIds.map((feedId) => ({ data: { feedId }, singletonKey: feedId })),
      )
      .catch((e) => console.error("boss.insert(feed-refresh) failed for OPML import:", e))
  }

  return c.json({ code: 0, data: { successfulItems, conflictItems, parsedErrorItems } })
})

// GET /subscriptions/export — export as OPML 2.0
app.get("/export", async (c) => {
  const userId = c.get("session")!.user.id

  const subs = await db
    .select({
      feedUrl: feedsTable.url,
      feedTitle: feedsTable.title,
      feedSiteUrl: feedsTable.siteUrl,
      subTitle: subscriptionsTable.title,
      category: subscriptionsTable.category,
    })
    .from(subscriptionsTable)
    .innerJoin(feedsTable, eq(subscriptionsTable.feedId, feedsTable.id))
    .where(and(eq(subscriptionsTable.userId, userId), eq(subscriptionsTable.type, "feed")))
    .execute()

  // Group by category
  const byCategory = new Map<string, typeof subs>()
  for (const sub of subs) {
    const cat = sub.category ?? ""
    if (!byCategory.has(cat)) byCategory.set(cat, [])
    byCategory.get(cat)!.push(sub)
  }

  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<opml version="2.0">',
    "  <head>",
    "    <title>Folo Subscriptions</title>",
    `    <dateCreated>${new Date().toUTCString()}</dateCreated>`,
    "  </head>",
    "  <body>",
  ]

  for (const [category, catSubs] of byCategory) {
    const renderOutline = (sub: (typeof subs)[0], indent: string) => {
      const title = escapeXmlAttr(sub.subTitle ?? sub.feedTitle ?? sub.feedUrl)
      const xmlUrl = escapeXmlAttr(sub.feedUrl)
      const htmlUrl = escapeXmlAttr(sub.feedSiteUrl ?? "")
      return `${indent}<outline type="rss" text="${title}" title="${title}" xmlUrl="${xmlUrl}" htmlUrl="${htmlUrl}"/>`
    }

    if (category) {
      lines.push(
        `    <outline text="${escapeXmlAttr(category)}" title="${escapeXmlAttr(category)}">`,
      )
      for (const sub of catSubs) lines.push(renderOutline(sub, "      "))
      lines.push("    </outline>")
    } else {
      for (const sub of catSubs) lines.push(renderOutline(sub, "    "))
    }
  }

  lines.push("  </body>", "</opml>")

  const opml = lines.join("\n")
  return new Response(opml, {
    headers: {
      "Content-Type": "text/xml; charset=utf-8",
      "Content-Disposition": 'attachment; filename="subscriptions.opml"',
    },
  })
})

export const subscriptionsRoute = app
