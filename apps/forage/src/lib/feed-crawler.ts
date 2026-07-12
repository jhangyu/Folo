import { and, desc, eq, inArray, min, sql } from "drizzle-orm"
import type { Job } from "pg-boss"

import { db, entriesTable, feedsTable, subscriptionsTable } from "../db"
import { boss } from "./boss"
import { addJitter, AUTO_MAX_INTERVAL, computeEffectiveInterval } from "./crawl-interval"
import { generateSnowflakeId } from "./id"
import { FEED_REFRESH_ALL_QUEUE, FEED_REFRESH_QUEUE } from "./queues"
import { parseRSSXML } from "./rss-parser"
import { safeFetch } from "./safe-fetch"

export interface ScheduleFeedRefreshOptions {
  priority?: number
}

// Job dedup via singletonKey (pg-boss retry removed — app-level backoff via nextCheckAt)
export async function scheduleFeedRefresh(
  feedId: string,
  options?: ScheduleFeedRefreshOptions,
): Promise<string | null> {
  return boss.send(
    FEED_REFRESH_QUEUE,
    { feedId },
    {
      singletonKey: feedId,
      ...(options?.priority !== undefined ? { priority: options.priority } : {}),
    },
  )
}

/**
 * Compute the median of positive inter-entry intervals from the 50 most recent entries.
 * Requires ≥3 positive diffs; returns null otherwise.
 * Result is in minutes.
 */
async function computeMedianPublishInterval(feedId: string): Promise<number | null> {
  const recentEntries = await db
    .select({ publishedAt: entriesTable.publishedAt })
    .from(entriesTable)
    .where(eq(entriesTable.feedId, feedId))
    .orderBy(desc(entriesTable.publishedAt))
    .limit(50)

  if (recentEntries.length < 2) return null

  // Compute positive inter-entry intervals (in minutes)
  const diffs: number[] = []
  for (let i = 0; i < recentEntries.length - 1; i++) {
    const newer = recentEntries[i]!.publishedAt.getTime()
    const older = recentEntries[i + 1]!.publishedAt.getTime()
    const diffMinutes = (newer - older) / (1000 * 60)
    if (diffMinutes > 0) {
      diffs.push(diffMinutes)
    }
  }

  if (diffs.length < 3) return null

  // Median of sorted positive diffs
  diffs.sort((a, b) => a - b)
  const mid = Math.floor(diffs.length / 2)
  const median = diffs.length % 2 === 0 ? (diffs[mid - 1]! + diffs[mid]!) / 2 : diffs[mid]!
  return Math.round(median)
}

/**
 * Query the minimum user-configured refresh interval for a feed's subscribers.
 * Returns null if no subscriber has set a preference.
 */
async function getUserMinInterval(feedId: string): Promise<number | null> {
  const [result] = await db
    .select({ minInterval: min(subscriptionsTable.refreshIntervalMinutes) })
    .from(subscriptionsTable)
    .where(
      and(
        eq(subscriptionsTable.feedId, feedId),
        sql`${subscriptionsTable.refreshIntervalMinutes} IS NOT NULL`,
      ),
    )

  return result?.minInterval ?? null
}

/**
 * Compute nextCheckAt for a feed and update feeds row with it.
 * Called at every terminal outcome of the per-feed worker.
 */
async function setNextCheckAt(
  feedId: string,
  opts: {
    medianMinutes: number | null
    ttl: number | null
    isError?: boolean
  },
): Promise<void> {
  const userMinInterval = await getUserMinInterval(feedId)
  const effective = computeEffectiveInterval({
    userMinInterval,
    medianMinutes: opts.medianMinutes,
    ttl: opts.ttl,
  })

  let intervalMinutes: number
  if (opts.isError) {
    // Error backoff: double the effective interval, capped at AUTO_MAX_INTERVAL
    intervalMinutes = addJitter(Math.min(effective * 2, AUTO_MAX_INTERVAL))
  } else {
    intervalMinutes = addJitter(effective)
  }

  const nextCheckAt = new Date(Date.now() + intervalMinutes * 60 * 1000)
  await db.update(feedsTable).set({ nextCheckAt }).where(eq(feedsTable.id, feedId))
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
                errorCount: 0,
                updatedAt: new Date(),
              })
              .where(eq(feedsTable.id, feedId))

            // 304: no new data — use existing median, don't recompute
            await setNextCheckAt(feedId, {
              medianMinutes: feed.medianPublishIntervalMinutes,
              ttl: feed.ttl,
            })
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
          const parsedEntries = parsed.entries.slice(0, 500)

          if (parsedEntries.length > 0) {
            // ── Pre-filter: SELECT existing guids to avoid bulk re-insert ──
            const parsedGuids = parsedEntries.map((e) => e.guid)
            const existingRows = await db
              .select({
                guid: entriesTable.guid,
                title: entriesTable.title,
                content: entriesTable.content,
                description: entriesTable.description,
              })
              .from(entriesTable)
              .where(and(eq(entriesTable.feedId, feedId), inArray(entriesTable.guid, parsedGuids)))

            const existingByGuid = new Map(existingRows.map((r) => [r.guid, r]))

            // Split into new entries (insert) and existing entries (check for updates)
            const newEntries = parsedEntries.filter((e) => !existingByGuid.has(e.guid))
            const changedEntries: typeof parsedEntries = []
            for (const entry of parsedEntries) {
              const existing = existingByGuid.get(entry.guid)
              if (!existing) continue
              // Compare content fields in-memory — no schema column needed
              if (
                (entry.title ?? null) !== (existing.title ?? null) ||
                (entry.content ?? null) !== (existing.content ?? null) ||
                (entry.description ?? null) !== (existing.description ?? null)
              ) {
                changedEntries.push(entry)
              }
            }

            const latestDate = parsedEntries.reduce<Date>((max, e) => {
              const d = e.publishedAt ? new Date(e.publishedAt) : new Date()
              return new Date(Math.max(d.getTime(), max.getTime()))
            }, new Date(0))

            // Insert new entries + update changed entries + update feed metadata atomically
            await db.transaction(async (tx) => {
              if (newEntries.length > 0) {
                await tx
                  .insert(entriesTable)
                  .values(
                    newEntries.map((entry) => ({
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
              }

              // Update entries whose content has changed (propagate post-publish edits)
              for (const entry of changedEntries) {
                await tx
                  .update(entriesTable)
                  .set({
                    title: entry.title,
                    content: entry.content,
                    description: entry.description,
                    updatedAt: new Date(),
                  })
                  .where(and(eq(entriesTable.feedId, feedId), eq(entriesTable.guid, entry.guid)))
              }

              await tx
                .update(feedsTable)
                .set({
                  latestEntryPublishedAt: latestDate,
                  errorMessage: null,
                  errorAt: null,
                  errorCount: 0,
                  updatedAt: new Date(),
                  checkedAt: new Date(),
                  etagHeader: res.headers.get("etag") || null,
                  lastModifiedHeader: res.headers.get("last-modified") || null,
                  ttl: parsed.ttl || null,
                })
                .where(eq(feedsTable.id, feedId))
            })

            // Success with entries: recompute median from the latest data
            // (new inserts or content updates both indicate active feed)
            const medianMinutes = await computeMedianPublishInterval(feedId)
            if (medianMinutes != null) {
              await db
                .update(feedsTable)
                .set({ medianPublishIntervalMinutes: medianMinutes })
                .where(eq(feedsTable.id, feedId))
            }

            // Analytics: rolling approximation of publish cadence, driven only by genuinely
            // new entries inserted this crawl. Clamp the elapsed window to >= 1 week so a
            // feed's first crawl (or a crawl right after a long gap) doesn't spike the rate.
            if (newEntries.length > 0) {
              const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000
              const msSinceLastCheck = feed.checkedAt
                ? Date.now() - feed.checkedAt.getTime()
                : ONE_WEEK_MS
              const weeksSinceLastCheck = Math.max(msSinceLastCheck, ONE_WEEK_MS) / ONE_WEEK_MS
              const updatesPerWeek = Math.round(newEntries.length / weeksSinceLastCheck)
              await db.update(feedsTable).set({ updatesPerWeek }).where(eq(feedsTable.id, feedId))
            }

            await setNextCheckAt(feedId, {
              medianMinutes: medianMinutes ?? feed.medianPublishIntervalMinutes,
              ttl: parsed.ttl || feed.ttl,
            })
          } else {
            await db
              .update(feedsTable)
              .set({
                errorMessage: null,
                errorAt: null,
                errorCount: 0,
                updatedAt: new Date(),
                checkedAt: new Date(),
                etagHeader: res.headers.get("etag") || null,
                lastModifiedHeader: res.headers.get("last-modified") || null,
                ttl: parsed.ttl || null,
              })
              .where(eq(feedsTable.id, feedId))

            // Success with no new entries: use existing median
            await setNextCheckAt(feedId, {
              medianMinutes: feed.medianPublishIntervalMinutes,
              ttl: parsed.ttl || feed.ttl,
            })
          }
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err)
          // (d) Catch-block DB write protection
          try {
            await db
              .update(feedsTable)
              .set({
                errorMessage: message,
                errorAt: new Date(),
                errorCount: sql`COALESCE(${feedsTable.errorCount}, 0) + 1`,
                updatedAt: new Date(),
              })
              .where(eq(feedsTable.id, feedId))

            // Error backoff: fetch current feed state for median/ttl
            const [currentFeed] = await db
              .select({
                medianPublishIntervalMinutes: feedsTable.medianPublishIntervalMinutes,
                ttl: feedsTable.ttl,
              })
              .from(feedsTable)
              .where(eq(feedsTable.id, feedId))
              .limit(1)

            if (currentFeed) {
              await setNextCheckAt(feedId, {
                medianMinutes: currentFeed.medianPublishIntervalMinutes,
                ttl: currentFeed.ttl,
                isError: true,
              })
            }
          } catch (dbErr) {
            console.error("Failed to record feed error:", feedId, dbErr)
          }
        }
      }
    },
  )

  // Fan-out: query feeds due for refresh based on nextCheckAt
  await boss.work(FEED_REFRESH_ALL_QUEUE, async (_jobs: Job[]) => {
    const rows = await db
      .select({ id: feedsTable.id })
      .from(feedsTable)
      .where(
        and(
          sql`EXISTS (SELECT 1 FROM ${subscriptionsTable} WHERE ${subscriptionsTable.feedId} = ${feedsTable.id} AND ${subscriptionsTable.type} = 'feed')`,
          sql`(${feedsTable.nextCheckAt} IS NULL OR ${feedsTable.nextCheckAt} <= NOW())`,
        ),
      )

    const jobs = rows.map((r) => ({
      data: { feedId: r.id },
      singletonKey: r.id,
    }))
    if (jobs.length > 0) await boss.insert(FEED_REFRESH_QUEUE, jobs)
  })

  // Changed from */30 to */5 — 5-minute tick for adaptive scheduling
  await boss.schedule(FEED_REFRESH_ALL_QUEUE, "*/5 * * * *")
}
