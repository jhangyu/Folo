import { and, count, desc, eq, gte, inArray } from "drizzle-orm"
import { Hono } from "hono"
import { z } from "zod"

import { getCached } from "../cache"
import { db, feedsTable, subscriptionsTable } from "../db"

const trendingApp = new Hono()

const RANGE_DAYS: Record<"1d" | "3d" | "7d" | "30d", number> = {
  "1d": 1,
  "3d": 3,
  "7d": 7,
  "30d": 30,
}

// GET /trending/feeds — get trending feeds ranked by recent subscription growth
trendingApp.get("/feeds", async (c) => {
  const querySchema = z.object({
    range: z.enum(["1d", "3d", "7d", "30d"]).optional(),
    view: z.coerce.number().int().min(-1).max(5).optional(),
    limit: z.coerce.number().int().positive().max(100).default(20).optional(),
    language: z.enum(["eng", "cmn"]).optional(),
  })
  const result = querySchema.safeParse(c.req.query())
  if (!result.success) {
    return c.json({ error: "Invalid query parameters" }, 400)
  }
  const { range = "7d", view, language, limit = 20 } = result.data

  // language is a no-op — feeds table has no language column
  const data = await getCached(`trending:${range}:${view}:${language}`, 300, async () => {
    const days = RANGE_DAYS[range]
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000)

    // Step 1: Aggregate subscription counts per feed within the time window
    const conditions = [
      gte(subscriptionsTable.createdAt, since),
      eq(subscriptionsTable.type, "feed"),
    ]
    if (view !== undefined) {
      conditions.push(eq(subscriptionsTable.view, view))
    }

    const subscriptionCounts = await db
      .select({
        feedId: subscriptionsTable.feedId,
        recentSubscriptionCount: count(subscriptionsTable.id),
      })
      .from(subscriptionsTable)
      .where(and(...conditions))
      .groupBy(subscriptionsTable.feedId)
      .orderBy(desc(count(subscriptionsTable.id)))
      .limit(limit)
      .execute()

    if (subscriptionCounts.length === 0) return []

    const feedIds = subscriptionCounts
      .map((r) => r.feedId)
      .filter((id): id is string => id !== null)

    if (feedIds.length === 0) return []

    // Step 2: Fetch feed details for the trending feed IDs
    const feeds = await db
      .select({
        id: feedsTable.id,
        title: feedsTable.title,
        url: feedsTable.url,
        description: feedsTable.description,
        image: feedsTable.image,
        siteUrl: feedsTable.siteUrl,
        subscriptionCount: feedsTable.subscriptionCount,
        updatesPerWeek: feedsTable.updatesPerWeek,
        latestEntryPublishedAt: feedsTable.latestEntryPublishedAt,
      })
      .from(feedsTable)
      .where(inArray(feedsTable.id, feedIds))
      .execute()

    // Build feed map and preserve ranking order from subscriptionCounts
    const feedMap = new Map(feeds.map((f) => [f.id, f]))

    return subscriptionCounts
      .map((sc) => {
        const feed = feedMap.get(sc.feedId ?? "")
        if (!feed) return null
        return {
          ...feed,
          recentSubscriptionCount: sc.recentSubscriptionCount,
        }
      })
      .filter(Boolean)
  })

  const shaped = (
    data as Array<{
      id: string
      title: string | null
      url: string
      description: string | null
      image: string | null
      siteUrl: string | null
      subscriptionCount: number | null
      updatesPerWeek: number | null
      latestEntryPublishedAt: Date | null
      recentSubscriptionCount: number
    }>
  ).map((item) => ({
    feedId: item.id,
    view: null,
    feed: {
      id: item.id,
      title: item.title,
      url: item.url,
      description: item.description,
      image: item.image,
      siteUrl: item.siteUrl,
    },
    analytics: {
      subscriptionCount: item.subscriptionCount,
      updatesPerWeek: item.updatesPerWeek,
      latestEntryPublishedAt: item.latestEntryPublishedAt,
    },
  }))

  return c.json({ code: 0, data: shaped })
})

export const trendingRoute = trendingApp
