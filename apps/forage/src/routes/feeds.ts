import { desc, eq, inArray } from "drizzle-orm"
import { Hono } from "hono"
import { z } from "zod"

import { db, entriesTable, feedsTable } from "../db"
import { scheduleFeedRefresh } from "../lib/feed-crawler"
import { parseRSSXML } from "../lib/rss-parser"
import { safeFetch, SafeFetchError } from "../lib/safe-fetch"
import type { AuthVariables } from "../middleware"
import { requireAuth } from "../middleware"

const app = new Hono<{ Variables: AuthVariables }>()

// Escape XML special characters to prevent injection
const escapeXml = (s: string) =>
  s.replaceAll(
    /[<>&'"]/g,
    (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!,
  )

// Apply auth to all routes
app.use("/*", requireAuth)

// GET /feeds — get feed by ID or URL
app.get("/", async (c) => {
  const querySchema = z.object({
    id: z.string().optional(),
    url: z.string().optional(),
  })
  const result = querySchema.safeParse(c.req.query())
  if (!result.success) {
    return c.json({ code: 400, message: "Invalid query parameters" }, 400)
  }
  if (!result.data.id && !result.data.url) {
    return c.json({ code: 400, message: "Either id or url is required" }, 400)
  }

  const where = result.data.id
    ? eq(feedsTable.id, result.data.id)
    : eq(feedsTable.url, result.data.url!)

  const rows = await db.select().from(feedsTable).where(where).limit(1).execute()

  if (rows.length === 0) {
    // If searched by id (not url), we can't discover — return 404
    if (!result.data.url) {
      return c.json({ code: 404, message: "Feed not found" }, 404)
    }

    // Feed Discovery: fetch RSS URL, parse XML, return metadata + entries
    try {
      const { response: rssResponse, text } = await safeFetch(result.data.url, {
        timeoutMs: 15000,
      })
      if (!rssResponse.ok) {
        return c.json({ code: 404, message: "Failed to fetch feed" }, 404)
      }

      const xml = text()
      const parsed = parseRSSXML(xml)

      return c.json({
        code: 0,
        data: {
          feed: {
            id: "",
            type: "feed",
            title: parsed.title,
            description: parsed.description,
            siteUrl: parsed.siteUrl,
            url: result.data.url,
            checkedAt: new Date().toISOString(),
            ttl: 60,
            lastModifiedHeader: null,
            etagHeader: null,
            errorMessage: null,
            errorAt: null,
          },
          entries: parsed.entries,
          readCount: 0,
          subscriptionCount: 0,
        },
      })
    } catch {
      return c.json({ code: 404, message: "Failed to fetch or parse feed" }, 404)
    }
  }

  const feed = rows[0]!

  // If feed metadata is empty (stub record from subscription), run discovery to populate
  if (!feed.title && result.data.url) {
    try {
      const { response: rssResponse, text } = await safeFetch(result.data.url, {
        timeoutMs: 15000,
      })
      if (rssResponse.ok) {
        const xml = text()
        const parsed = parseRSSXML(xml)

        // Update DB with discovered metadata
        await db
          .update(feedsTable)
          .set({
            title: parsed.title || null,
            description: parsed.description || null,
            siteUrl: parsed.siteUrl || null,
            updatedAt: new Date(),
          })
          .where(eq(feedsTable.id, feed.id))
          .execute()

        return c.json({
          code: 0,
          data: {
            feed: {
              id: feed.id,
              type: "feed",
              title: parsed.title,
              description: parsed.description,
              siteUrl: parsed.siteUrl,
              url: feed.url,
              checkedAt: new Date().toISOString(),
              ttl: 60,
              lastModifiedHeader: null,
              etagHeader: null,
              errorMessage: null,
              errorAt: null,
            },
            entries: parsed.entries,
            readCount: 0,
            subscriptionCount: feed.subscriptionCount ?? 0,
          },
        })
      }
    } catch {
      // Discovery failed, fall through to return DB record as-is
    }
  }

  // Query recent entries to populate the view preview
  const recentEntryRows = await db
    .select()
    .from(entriesTable)
    .where(eq(entriesTable.feedId, feed.id))
    .orderBy(desc(entriesTable.publishedAt))
    .limit(5)
    .execute()

  const entries = recentEntryRows.map((e) => ({
    title: e.title ?? "",
    url: e.url ?? "",
    guid: e.guid ?? e.url ?? "",
    content: e.content ?? "",
    author: e.author ?? "",
    authorUrl: e.authorUrl ?? "",
    publishedAt: e.publishedAt?.toISOString() ?? "",
    attachments:
      (e.attachments as { url: string; mime_type: string; size_in_bytes: string }[]) ?? [],
    media: (e.media as { url: string; type: string; width?: number; height?: number }[]) ?? [],
    insertedAt: e.insertedAt?.toISOString() ?? "",
    description: e.description ?? "",
    categories: (e.categories as string[]) ?? [],
    language: e.language ?? "",
  }))

  return c.json({
    code: 0,
    data: {
      feed,
      entries,
      readCount: 0,
      subscriptionCount: feed.subscriptionCount ?? 0,
      analytics: {
        updatesPerWeek: feed.updatesPerWeek ?? 0,
        subscriptionCount: feed.subscriptionCount ?? 0,
        latestEntryPublishedAt: feed.latestEntryPublishedAt?.toISOString() ?? null,
      },
    },
  })
})

// POST /feeds/analytics — get analytics for multiple feeds
app.post("/analytics", async (c) => {
  const bodySchema = z.object({
    id: z.array(z.string()),
  })
  const body = await c.req.json().catch(() => ({}))
  const result = bodySchema.safeParse(body)
  if (!result.success) {
    return c.json({ code: 400, message: "id is required" }, 400)
  }

  const ids = result.data.id
  const rows = await db
    .select({
      id: feedsTable.id,
      subscriptionCount: feedsTable.subscriptionCount,
      updatesPerWeek: feedsTable.updatesPerWeek,
      latestEntryPublishedAt: feedsTable.latestEntryPublishedAt,
    })
    .from(feedsTable)
    .where(inArray(feedsTable.id, ids))
    .execute()

  const data = Object.fromEntries(
    rows.map((r) => [
      r.id,
      {
        subscriptionCount: r.subscriptionCount ?? 0,
        updatesPerWeek: r.updatesPerWeek ?? 0,
        latestEntryPublishedAt: r.latestEntryPublishedAt?.toISOString() ?? null,
      },
    ]),
  )

  return c.json({ code: 0, data: { analytics: data } })
})

// GET /feeds/refresh — trigger feed re-crawl
app.get("/refresh", async (c) => {
  const querySchema = z.object({
    id: z.string(),
    priority: z.coerce.number().optional(),
  })
  const result = querySchema.safeParse(c.req.query())
  if (!result.success) {
    return c.json({ code: 400, message: "id is required" }, 400)
  }

  const { id, priority } = result.data

  // Verify feed exists
  const feedRows = await db
    .select()
    .from(feedsTable)
    .where(eq(feedsTable.id, id))
    .limit(1)
    .execute()
  if (feedRows.length === 0) {
    return c.json({ code: 404, message: "Feed not found" }, 404)
  }

  // Enqueue refresh job via scheduleFeedRefresh so the manual path shares the
  // same singletonKey dedup as the cron-driven path.
  const jobId = await scheduleFeedRefresh(id, priority !== undefined ? { priority } : undefined)

  return c.json({ code: 0, data: { jobId, status: "queued" } })
})

// GET /feeds/reset — reset feed (clear entries), only owner may reset
app.get("/reset", async (c) => {
  const querySchema = z.object({ id: z.string() })
  const result = querySchema.safeParse(c.req.query())
  if (!result.success) {
    return c.json({ code: 400, message: "id is required" }, 400)
  }

  const { id } = result.data
  const userId = c.get("session")!.user.id

  // Check feed exists and is owned by current user
  const feedRows = await db
    .select()
    .from(feedsTable)
    .where(eq(feedsTable.id, id))
    .limit(1)
    .execute()
  if (feedRows.length === 0) {
    return c.json({ code: 404, message: "Feed not found" }, 404)
  }
  if (feedRows[0]!.ownerUserId !== userId) {
    return c.json({ code: 403, message: "Forbidden: you are not the owner of this feed" }, 403)
  }

  // Delete all entries for the feed
  await db.delete(entriesTable).where(eq(entriesTable.feedId, id)).execute()

  // Update feed's updatedAt
  await db.update(feedsTable).set({ updatedAt: new Date() }).where(eq(feedsTable.id, id)).execute()

  return c.json({ code: 0, data: null })
})

// GET /feeds/claim/message — get ownership verification message
app.get("/claim/message", async (c) => {
  const querySchema = z.object({ feedId: z.string() })
  const result = querySchema.safeParse(c.req.query())
  if (!result.success) {
    return c.json({ code: 400, message: "feedId is required" }, 400)
  }

  const userId = c.get("session")!.user.id
  const { feedId } = result.data
  const safeUserId = escapeXml(userId)
  const safeFeedId = escapeXml(feedId)

  const json = JSON.stringify({ follow_challenge: { userId, feedId } })
  const xml = `<follow_challenge><userId>${safeUserId}</userId><feedId>${safeFeedId}</feedId></follow_challenge>`

  return c.json({
    code: 0,
    data: {
      content: json, // plain-text representation of the challenge token
      description:
        "To claim this feed, publish the challenge content anywhere in your feed, then submit the verification challenge.",
      json,
      xml,
    },
  })
})

// POST /feeds/claim/challenge — submit ownership claim challenge
app.post("/claim/challenge", async (c) => {
  const bodySchema = z.object({ feedId: z.string() })
  const body = await c.req.json().catch(() => ({}))
  const result = bodySchema.safeParse(body)
  if (!result.success) {
    return c.json({ code: 400, message: "feedId is required" }, 400)
  }

  const { feedId } = result.data
  const userId = c.get("session")!.user.id

  // Verify feed exists
  const feedRows = await db
    .select()
    .from(feedsTable)
    .where(eq(feedsTable.id, feedId))
    .limit(1)
    .execute()
  if (feedRows.length === 0) {
    return c.json({ code: 404, message: "Feed not found" }, 404)
  }
  const feed = feedRows[0]!

  // Check if already claimed by a different user
  if (feed.ownerUserId && feed.ownerUserId !== userId) {
    return c.json({ code: 409, message: "Feed already claimed by another user" }, 409)
  }

  // Validate feed URL and fetch with SSRF protection
  let content: string
  try {
    const { text } = await safeFetch(feed.url, { timeoutMs: 10_000 })
    content = text()
  } catch (err: unknown) {
    if (
      err instanceof SafeFetchError &&
      (err.code === "BLOCKED_IP" || err.code === "BLOCKED_PROTOCOL")
    ) {
      return c.json({ code: 403, message: "Feed URL points to a private network" }, 403)
    }
    return c.json({ code: 500, message: "Failed to fetch feed content" }, 500)
  }

  // The feed content must contain both userId and feedId (json or xml format)
  if (!content.includes(userId) || !content.includes(feedId)) {
    return c.json(
      {
        code: 403,
        message: "Ownership verification failed: challenge token not found in feed content",
      },
      403,
    )
  }

  // Set ownerUserId on the feed
  await db
    .update(feedsTable)
    .set({ ownerUserId: userId })
    .where(eq(feedsTable.id, feedId))
    .execute()

  return c.json({ code: 0, data: null })
})

// GET /feeds/claim/list — list claimed feeds
app.get("/claim/list", async (c) => {
  const userId = c.get("session")!.user.id

  const rows = await db
    .select({
      id: feedsTable.id,
      title: feedsTable.title,
      url: feedsTable.url,
      subscriptionCount: feedsTable.subscriptionCount,
    })
    .from(feedsTable)
    .where(eq(feedsTable.ownerUserId, userId))
    .execute()

  return c.json({
    code: 0,
    data: rows.map((r) => ({
      feed: { id: r.id, title: r.title ?? "", url: r.url },
      subscriptionCount: r.subscriptionCount ?? 0,
      tipAmount: 0,
    })),
  })
})

export const feedsRoute = app
