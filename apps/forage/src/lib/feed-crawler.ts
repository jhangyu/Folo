import { eq } from "drizzle-orm"
import type { Job } from "pg-boss"

import { db, entriesTable, feedsTable, subscriptionsTable } from "../db"
import { boss } from "./boss"
import { generateSnowflakeId } from "./id"
import { parseRSSXML } from "./rss-parser"

// Blocks private/loopback IP ranges to prevent SSRF
function isSsrfUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return true
    const host = parsed.hostname
    if (
      host === "localhost" ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(?:1[6-9]|2\d|3[01])\./.test(host)
    )
      return true
    return false
  } catch {
    return true
  }
}

// (b) + (c) Job dedup via singletonKey + retry config
export async function scheduleFeedRefresh(feedId: string): Promise<void> {
  await boss.send(
    "feed-refresh",
    { feedId },
    { singletonKey: feedId, retryLimit: 2, retryDelay: 60 },
  )
}

export async function registerFeedCrawler(): Promise<void> {
  await boss.createQueue("feed-refresh")
  await boss.createQueue("feed-refresh-all")

  await boss.work(
    "feed-refresh",
    { localConcurrency: 5 },
    async (jobs: Job<{ feedId: string }>[]) => {
      for (const job of jobs) {
        const { feedId } = job.data
        try {
          const [feed] = await db
            .select()
            .from(feedsTable)
            .where(eq(feedsTable.id, feedId))
            .limit(1)
          if (!feed) continue

          const { url } = feed
          if (isSsrfUrl(url)) throw new Error(`Blocked URL: ${url}`)

          const fetchHeaders: Record<string, string> = { "User-Agent": "Folo/1.0 RSS Reader" }
          if (feed.etagHeader) fetchHeaders["If-None-Match"] = feed.etagHeader
          if (feed.lastModifiedHeader) fetchHeaders["If-Modified-Since"] = feed.lastModifiedHeader

          const res = await fetch(url, {
            headers: fetchHeaders,
            signal: AbortSignal.timeout(30000),
          })

          if (res.status === 304) {
            await db
              .update(feedsTable)
              .set({
                checkedAt: new Date(),
                errorMessage: null,
                errorAt: null,
                updatedAt: new Date(),
              })
              .where(eq(feedsTable.id, feedId))
            continue
          }
          // (a) HTTP status check
          if (!res.ok) throw new Error(`HTTP ${res.status}`)
          const xml = await res.text()
          const parsed = parseRSSXML(xml)

          // (f) Entry count cap
          const entriesToInsert = parsed.entries.slice(0, 500)

          if (entriesToInsert.length > 0) {
            await db
              .insert(entriesTable)
              .values(
                entriesToInsert.map((entry) => ({
                  id: generateSnowflakeId(),
                  feedId,
                  title: entry.title,
                  url: entry.url,
                  content: entry.content,
                  description: entry.description,
                  guid: entry.guid,
                  author: entry.author,
                  media: entry.media as {
                    url: string
                    type: "photo" | "video"
                    width?: number
                    height?: number
                  }[],
                  attachments: entry.attachments.map((a) => ({
                    url: a.url,
                    mime_type: a.mime_type,
                    size_in_bytes: a.size_in_bytes || undefined,
                  })),
                  categories: entry.categories.length > 0 ? entry.categories : null,
                  extra: null,
                  language: entry.language || parsed.language || null,
                  authorUrl: entry.authorUrl || null,
                  insertedAt: new Date(),
                  publishedAt: entry.publishedAt ? new Date(entry.publishedAt) : new Date(),
                })),
              )
              .onConflictDoNothing({ target: [entriesTable.feedId, entriesTable.guid] })

            const latestDate = entriesToInsert.reduce<Date>((max, e) => {
              const d = e.publishedAt ? new Date(e.publishedAt) : new Date()
              return Math.max(d, max)
            }, new Date(0))

            await db
              .update(feedsTable)
              .set({
                latestEntryPublishedAt: latestDate,
                errorMessage: null,
                errorAt: null,
                updatedAt: new Date(),
                checkedAt: new Date(),
                etagHeader: res.headers.get("etag") || null,
                lastModifiedHeader: res.headers.get("last-modified") || null,
                ttl: parsed.ttl || null,
              })
              .where(eq(feedsTable.id, feedId))
          } else {
            await db
              .update(feedsTable)
              .set({
                errorMessage: null,
                errorAt: null,
                updatedAt: new Date(),
                checkedAt: new Date(),
                etagHeader: res.headers.get("etag") || null,
                lastModifiedHeader: res.headers.get("last-modified") || null,
                ttl: parsed.ttl || null,
              })
              .where(eq(feedsTable.id, feedId))
          }
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err)
          // (d) Catch-block DB write protection
          try {
            await db
              .update(feedsTable)
              .set({ errorMessage: message, errorAt: new Date(), updatedAt: new Date() })
              .where(eq(feedsTable.id, feedId))
          } catch (dbErr) {
            console.error("Failed to record feed error:", feedId, dbErr)
          }
        }
      }
    },
  )

  // (g) Batch boss.insert in refresh-all
  await boss.work("feed-refresh-all", async (_jobs: Job[]) => {
    const rows = await db
      .selectDistinct({ feedId: subscriptionsTable.feedId })
      .from(subscriptionsTable)
      .where(eq(subscriptionsTable.type, "feed"))

    const jobs = rows
      .filter((r) => r.feedId)
      .map((r) => ({
        data: { feedId: r.feedId! },
        singletonKey: r.feedId!,
      }))
    if (jobs.length > 0) await boss.insert("feed-refresh", jobs)
  })

  await boss.schedule("feed-refresh-all", "*/30 * * * *")
}
