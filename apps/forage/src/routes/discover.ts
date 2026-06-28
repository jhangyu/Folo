import { ilike, or } from "drizzle-orm"
import { Hono } from "hono"
import { z } from "zod"

import { getCached } from "../cache"
import { db, feedsTable, listsTable } from "../db"
import { env } from "../env"

const discoverApp = new Hono()

/**
 * Proxy a request to the RSSHub API.
 * Returns {} gracefully when RSSHUB_API_URL is not configured.
 */
async function proxyRSSHub(
  path: string,
  query?: Record<string, string | undefined>,
): Promise<unknown> {
  if (!env.RSSHUB_API_URL) return {}

  const url = new URL(path, env.RSSHUB_API_URL)
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined) url.searchParams.set(k, v)
    }
  }

  try {
    const res = await fetch(url.toString(), { signal: AbortSignal.timeout(10_000) })
    if (!res.ok) return {}
    return res.json()
  } catch {
    return {}
  }
}

// POST /discover — search for feeds or lists by keyword (public, no auth required)
discoverApp.post("/", async (c) => {
  const bodySchema = z.object({
    keyword: z.string().min(1).max(100),
    target: z.enum(["feeds", "lists"]).optional(),
  })
  const body = await c.req.json().catch(() => ({}))
  const result = bodySchema.safeParse(body)
  if (!result.success) {
    return c.json({ error: "keyword is required" }, 400)
  }
  const { keyword, target } = result.data

  const data = await getCached(`discover:${keyword}:${target}`, 30, async () => {
    const escaped = keyword.replaceAll(/[%_\\]/g, (ch) => `\\${ch}`)
    const pattern = `%${escaped}%`
    const items: Array<{ feed?: unknown; list?: unknown; subscriptionCount: number }> = []

    if (!target || target === "feeds") {
      const rows = await db
        .select()
        .from(feedsTable)
        .where(or(ilike(feedsTable.title, pattern), ilike(feedsTable.description, pattern)))
        .limit(20)
        .execute()
      items.push(...rows.map((feed) => ({ feed, subscriptionCount: feed.subscriptionCount ?? 0 })))
    }

    if (!target || target === "lists") {
      const rows = await db
        .select()
        .from(listsTable)
        .where(or(ilike(listsTable.title, pattern), ilike(listsTable.description, pattern)))
        .limit(20)
        .execute()
      items.push(...rows.map((list) => ({ list, subscriptionCount: list.subscriptionCount ?? 0 })))
    }

    return items
  })

  return c.json({ code: 0, data })
})

// GET /discover/rsshub — browse RSSHub routes by category/namespace
discoverApp.get("/rsshub", async (c) => {
  const querySchema = z.object({
    category: z.string().optional(),
    categories: z.string().optional(),
    namespace: z.string().optional(),
    lang: z.string().optional(),
  })
  const result = querySchema.safeParse(c.req.query())
  if (!result.success) {
    return c.json({ error: "Invalid query parameters" }, 400)
  }

  const { category, categories, namespace, lang } = result.data
  const data = await proxyRSSHub("/api/route-list", { category, categories, namespace, lang })
  return c.json({ code: 0, data })
})

// GET /discover/rsshub/route — get specific RSSHub route details
discoverApp.get("/rsshub/route", async (c) => {
  const querySchema = z.object({ route: z.string().max(500) })
  const result = querySchema.safeParse(c.req.query())
  if (!result.success) {
    return c.json({ error: "route is required" }, 400)
  }

  const { route } = result.data
  const data = await proxyRSSHub("/api/route-detail", { route })
  return c.json({ code: 0, data })
})

// GET /discover/rsshub-analytics — get RSSHub analytics data
discoverApp.get("/rsshub-analytics", async (c) => {
  const data = await proxyRSSHub("/api/analytics")
  return c.json({ code: 0, data })
})

export const discoverRoute = discoverApp
