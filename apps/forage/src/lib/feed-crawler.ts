import { eq } from "drizzle-orm"
import type { Job } from "pg-boss"

import { db, entriesTable, feedsTable, subscriptionsTable } from "../db"
import { boss } from "./boss"
import { generateSnowflakeId } from "./id"
import { FEED_REFRESH_ALL_QUEUE, FEED_REFRESH_QUEUE } from "./queues"
import { parseRSSXML } from "./rss-parser"
import { safeFetch } from "./safe-fetch"

export interface ScheduleFeedRefreshOptions {
  priority?: number
}

// (b) + (c) Job dedup via singletonKey + retry config
export async function scheduleFeedRefresh(
  feedId: string,
  options?: ScheduleFeedRefreshOptions,
): Promise<string | null> {
  return boss.send(
    FEED_REFRESH_QUEUE,
    { feedId },
    {
      singletonKey: feedId,
      retryLimit: 2,
      retryDelay: 60,
      ...(options?.priority !== undefined ? { priority: options.priority } : {}),
    },
  )
}

export async function registerFeedCrawler(): Promise<void> {
  await boss.createQueue(FEED_REFRESH_QUEUE)
  await boss.createQueue(FEED_REFRESH_ALL_QUEUE)

  await boss.work(
    FEED_REFRESH_QUEUE,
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

          const conditionalHeaders: Record<string, string> = {}
          if (feed.etagHeader) conditionalHeaders["If-None-Match"] = feed.etagHeader
          if (feed.lastModifiedHeader)
            conditionalHeaders["If-Modified-Since"] = feed.lastModifiedHeader

          const { response: res, text } = await safeFetch(url, {
            headers: conditionalHeaders,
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

          const contentType = res.headers.get("content-type") || ""
          if (contentType && !/xml|rss|atom|text/i.test(contentType)) {
            console.warn(`Feed ${url} returned unexpected content-type: ${contentType}`)
          }

          const xml = text()
          const parsed = parseRSSXML(xml)

          // (f) Entry count cap
          const entriesToInsert = parsed.entries.slice(0, 500)

          if (entriesToInsert.length > 0) {
            const latestDate = entriesToInsert.reduce<Date>((max, e) => {
              const d = e.publishedAt ? new Date(e.publishedAt) : new Date()
              return new Date(Math.max(d.getTime(), max.getTime()))
            }, new Date(0))

            // Insert entries and update feed metadata atomically so a mid-flight
            // throw can't leave entries inserted but etag/checkedAt lost.
            await db.transaction(async (tx) => {
              await tx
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

              await tx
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
            })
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
  await boss.work(FEED_REFRESH_ALL_QUEUE, async (_jobs: Job[]) => {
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
    if (jobs.length > 0) await boss.insert(FEED_REFRESH_QUEUE, jobs)
  })

  await boss.schedule(FEED_REFRESH_ALL_QUEUE, "*/30 * * * *")
}
