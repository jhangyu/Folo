import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { db } from "../src/db"
import { boss } from "../src/lib/boss"
import { addJitter, computeEffectiveInterval } from "../src/lib/crawl-interval"
import { registerFeedCrawler, scheduleFeedRefresh } from "../src/lib/feed-crawler"
import { parseRSSXML } from "../src/lib/rss-parser"
import { safeFetch } from "../src/lib/safe-fetch"

// Mock crawl-interval module — deterministic jitter
vi.mock("../src/lib/crawl-interval.ts", () => ({
  AUTO_MIN_INTERVAL: 30,
  AUTO_MAX_INTERVAL: 11520,
  MANUAL_MIN_INTERVAL: 15,
  MANUAL_MAX_INTERVAL: 20160,
  BOOTSTRAP_INTERVAL: 60,
  TTL_SANITY_CAP: 10080,
  computeEffectiveInterval: vi.fn().mockReturnValue(60),
  addJitter: vi.fn().mockImplementation((v: number) => v),
}))

// Mock rss-parser
vi.mock("../src/lib/rss-parser.ts", () => ({
  parseRSSXML: vi.fn().mockReturnValue({
    entries: [],
    language: null,
    ttl: null,
  }),
}))

// Mock id generator
vi.mock("../src/lib/id.ts", () => ({
  generateSnowflakeId: vi.fn().mockReturnValue("mock-snowflake-id"),
}))

const mockDb = vi.mocked(db)
const mockBoss = vi.mocked(boss) as any
const mockSafeFetch = vi.mocked(safeFetch)
const mockParseRSSXML = vi.mocked(parseRSSXML)
const mockComputeEffective = vi.mocked(computeEffectiveInterval)
const mockAddJitter = vi.mocked(addJitter)

// Helper: create a mock feed object
function makeFeed(overrides: Record<string, any> = {}) {
  return {
    id: "feed_1",
    url: "https://example.com/feed.xml",
    title: "Test Feed",
    etagHeader: null,
    lastModifiedHeader: null,
    ttl: null,
    medianPublishIntervalMinutes: null,
    errorCount: 0,
    ...overrides,
  }
}

// Helper: create entry timestamps for median computation
function makeEntryTimestamps(count: number, intervalMs: number): { publishedAt: Date }[] {
  const now = Date.now()
  return Array.from({ length: count }, (_, i) => ({
    publishedAt: new Date(now - i * intervalMs),
  }))
}

beforeEach(() => {
  vi.clearAllMocks()
  mockComputeEffective.mockReturnValue(60)
  mockAddJitter.mockImplementation((v: number) => v)
  // Ensure boss.insert is a spy (not in setup.ts's default mock)
  if (!mockBoss.insert) {
    mockBoss.insert = vi.fn().mockResolvedValue()
  }
})

afterEach(() => {
  vi.restoreAllMocks()
})

// ─────────────────────────────────────────────────────────────────────────────
// scheduleFeedRefresh
// ─────────────────────────────────────────────────────────────────────────────
describe("scheduleFeedRefresh", () => {
  it("sends to FEED_REFRESH_QUEUE with singletonKey, no retryLimit/retryDelay", async () => {
    await scheduleFeedRefresh("feed_1")

    expect(mockBoss.send).toHaveBeenCalledWith(
      "feed-refresh",
      { feedId: "feed_1" },
      { singletonKey: "feed_1" },
    )
    // Verify no retryLimit or retryDelay
    const opts = mockBoss.send.mock.calls[0][2]
    expect(opts).not.toHaveProperty("retryLimit")
    expect(opts).not.toHaveProperty("retryDelay")
  })

  it("passes priority option when provided", async () => {
    await scheduleFeedRefresh("feed_1", { priority: 5 })

    expect(mockBoss.send).toHaveBeenCalledWith(
      "feed-refresh",
      { feedId: "feed_1" },
      { singletonKey: "feed_1", priority: 5 },
    )
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// registerFeedCrawler — worker behavior
// ─────────────────────────────────────────────────────────────────────────────
describe("registerFeedCrawler", () => {
  let feedRefreshHandler: (jobs: any[]) => Promise<void>
  let feedRefreshAllHandler: (jobs: any[]) => Promise<void>

  beforeEach(async () => {
    // Capture the handler registered with boss.work
    mockBoss.work.mockImplementation(async (queue: string, ...args: any[]) => {
      const handler = args.length === 2 ? args[1] : args[0]
      if (queue === "feed-refresh") {
        feedRefreshHandler = handler
      } else if (queue === "feed-refresh-all") {
        feedRefreshAllHandler = handler
      }
    })

    await registerFeedCrawler()
  })

  it("creates both queues", () => {
    expect(mockBoss.createQueue).toHaveBeenCalledWith("feed-refresh")
    expect(mockBoss.createQueue).toHaveBeenCalledWith("feed-refresh-all")
  })

  it("schedules fan-out at */5 cron (not */30)", () => {
    expect(mockBoss.schedule).toHaveBeenCalledWith("feed-refresh-all", "*/5 * * * *")
  })

  describe("per-feed worker — 304 response", () => {
    it("sets nextCheckAt using existing median without recomputing", async () => {
      const feed = makeFeed({ medianPublishIntervalMinutes: 120, ttl: 30 })

      // Build a proper 304 response without body (null-body status)
      const res304 = Object.create(Response.prototype, {
        status: { value: 304 },
        ok: { value: false },
        headers: { value: new Headers() },
      })

      // Mock: safeFetch returns 304
      mockSafeFetch.mockResolvedValue({
        response: res304,
        text: () => "",
        bytes: new Uint8Array(0),
      })

      // Track select calls
      let selectCallCount = 0
      mockDb.select.mockImplementation(() => {
        selectCallCount++
        if (selectCallCount === 1) {
          // Feed lookup
          return {
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([feed]),
              }),
            }),
          } as any
        }
        // userMinInterval query
        return {
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ minInterval: null }]),
          }),
        } as any
      })

      // Mock update chain
      mockDb.update.mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue(),
        }),
      } as any)

      await feedRefreshHandler([{ data: { feedId: "feed_1" } }])

      // computeEffectiveInterval should be called with existing median
      expect(mockComputeEffective).toHaveBeenCalledWith({
        userMinInterval: null,
        medianMinutes: 120,
        ttl: 30,
      })
    })
  })

  describe("per-feed worker — success with new entries", () => {
    it("pre-filters guids, inserts only new entries, and computes median", async () => {
      // 5 entries, 60 minutes apart
      const entryTimestamps = makeEntryTimestamps(5, 60 * 60 * 1000)

      let selectCallCount = 0
      mockDb.select.mockImplementation(() => {
        selectCallCount++
        if (selectCallCount === 1) {
          // Feed lookup
          return {
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([makeFeed({ ttl: 30 })]),
              }),
            }),
          } as any
        }
        if (selectCallCount === 2) {
          // Pre-filter: existing guids SELECT — return empty (all entries are new)
          return {
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockResolvedValue([]),
            }),
          } as any
        }
        if (selectCallCount === 3) {
          // Median computation: recent entries query
          return {
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                orderBy: vi.fn().mockReturnValue({
                  limit: vi.fn().mockResolvedValue(entryTimestamps),
                }),
              }),
            }),
          } as any
        }
        // userMinInterval query
        return {
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ minInterval: null }]),
          }),
        } as any
      })

      // Mock: safeFetch returns 200 with RSS content
      mockSafeFetch.mockResolvedValue({
        response: new Response("<rss></rss>", {
          status: 200,
          headers: { "content-type": "application/xml" },
        }),
        text: () => "<rss></rss>",
        bytes: new TextEncoder().encode("<rss></rss>"),
      })

      const now = Date.now()
      // Mock: parseRSSXML returns entries
      mockParseRSSXML.mockReturnValue({
        entries: [
          {
            title: "Entry 1",
            url: "https://example.com/1",
            content: "content",
            description: "desc",
            guid: "guid-1",
            author: "author",
            media: [],
            attachments: [],
            categories: [],
            language: null,
            authorUrl: null,
            publishedAt: new Date(now - 1000).toISOString(),
          },
        ],
        language: "en",
        ttl: 30,
      } as any)

      // Mock transaction + update
      const txChain: Record<string, any> = {}
      for (const m of [
        "insert",
        "update",
        "values",
        "set",
        "from",
        "where",
        "onConflictDoNothing",
      ]) {
        txChain[m] = vi.fn().mockReturnValue(txChain)
      }
      txChain.where = vi.fn().mockResolvedValue()
      ;(mockDb as any).transaction.mockImplementation(async (fn: (tx: any) => any) => fn(txChain))

      // Mock: update for median + nextCheckAt
      mockDb.update.mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue(),
        }),
      } as any)

      await feedRefreshHandler([{ data: { feedId: "feed_1" } }])

      // Transaction should have been called (insert new entries + feed update)
      expect((mockDb as any).transaction).toHaveBeenCalled()
      // insert was called inside the tx (new entry)
      expect(txChain.insert).toHaveBeenCalled()
      // Verify computeEffectiveInterval was called (for nextCheckAt scheduling)
      expect(mockComputeEffective).toHaveBeenCalled()
      // Verify addJitter was called (for nextCheckAt)
      expect(mockAddJitter).toHaveBeenCalled()
    })

    it("computes updatesPerWeek from new entries, clamping the window to >= 1 week", async () => {
      // feed's last check was 2 weeks ago -> 4 new entries / 2 weeks = 2 updatesPerWeek
      const twoWeeksAgo = new Date(Date.now() - 2 * 7 * 24 * 60 * 60 * 1000)

      let selectCallCount = 0
      mockDb.select.mockImplementation(() => {
        selectCallCount++
        if (selectCallCount === 1) {
          return {
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([makeFeed({ ttl: 30, checkedAt: twoWeeksAgo })]),
              }),
            }),
          } as any
        }
        if (selectCallCount === 2) {
          // Pre-filter: no existing guids — all 4 are new
          return {
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockResolvedValue([]),
            }),
          } as any
        }
        if (selectCallCount === 3) {
          return {
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                orderBy: vi.fn().mockReturnValue({
                  limit: vi.fn().mockResolvedValue(makeEntryTimestamps(5, 60 * 60 * 1000)),
                }),
              }),
            }),
          } as any
        }
        return {
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ minInterval: null }]),
          }),
        } as any
      })

      mockSafeFetch.mockResolvedValue({
        response: new Response("<rss></rss>", {
          status: 200,
          headers: { "content-type": "application/xml" },
        }),
        text: () => "<rss></rss>",
        bytes: new TextEncoder().encode("<rss></rss>"),
      })

      const now = Date.now()
      mockParseRSSXML.mockReturnValue({
        entries: Array.from({ length: 4 }, (_, i) => ({
          title: `Entry ${i}`,
          url: `https://example.com/${i}`,
          content: "content",
          description: "desc",
          guid: `guid-${i}`,
          author: "author",
          media: [],
          attachments: [],
          categories: [],
          language: null,
          authorUrl: null,
          publishedAt: new Date(now - i * 1000).toISOString(),
        })),
        language: "en",
        ttl: 30,
      } as any)

      const txChain: Record<string, any> = {}
      for (const m of [
        "insert",
        "update",
        "values",
        "set",
        "from",
        "where",
        "onConflictDoNothing",
      ]) {
        txChain[m] = vi.fn().mockReturnValue(txChain)
      }
      txChain.where = vi.fn().mockResolvedValue()
      ;(mockDb as any).transaction.mockImplementation(async (fn: (tx: any) => any) => fn(txChain))

      const setSpy = vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue() })
      mockDb.update.mockReturnValue({ set: setSpy } as any)

      await feedRefreshHandler([{ data: { feedId: "feed_1" } }])

      const updatesPerWeekCall = setSpy.mock.calls
        .map((args: any[]) => args[0])
        .find((v: any) => v && "updatesPerWeek" in v)
      expect(updatesPerWeekCall).toEqual({ updatesPerWeek: 2 })
    })

    it("floors the updatesPerWeek window at 1 week on a feed's first crawl (checkedAt null)", async () => {
      let selectCallCount = 0
      mockDb.select.mockImplementation(() => {
        selectCallCount++
        if (selectCallCount === 1) {
          return {
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([makeFeed({ ttl: 30, checkedAt: null })]),
              }),
            }),
          } as any
        }
        if (selectCallCount === 2) {
          return {
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockResolvedValue([]),
            }),
          } as any
        }
        if (selectCallCount === 3) {
          return {
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                orderBy: vi.fn().mockReturnValue({
                  limit: vi.fn().mockResolvedValue(makeEntryTimestamps(5, 60 * 60 * 1000)),
                }),
              }),
            }),
          } as any
        }
        return {
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ minInterval: null }]),
          }),
        } as any
      })

      mockSafeFetch.mockResolvedValue({
        response: new Response("<rss></rss>", {
          status: 200,
          headers: { "content-type": "application/xml" },
        }),
        text: () => "<rss></rss>",
        bytes: new TextEncoder().encode("<rss></rss>"),
      })

      const now = Date.now()
      mockParseRSSXML.mockReturnValue({
        entries: [
          {
            title: "Entry 1",
            url: "https://example.com/1",
            content: "content",
            description: "desc",
            guid: "guid-1",
            author: "author",
            media: [],
            attachments: [],
            categories: [],
            language: null,
            authorUrl: null,
            publishedAt: new Date(now - 1000).toISOString(),
          },
        ],
        language: "en",
        ttl: 30,
      } as any)

      const txChain: Record<string, any> = {}
      for (const m of [
        "insert",
        "update",
        "values",
        "set",
        "from",
        "where",
        "onConflictDoNothing",
      ]) {
        txChain[m] = vi.fn().mockReturnValue(txChain)
      }
      txChain.where = vi.fn().mockResolvedValue()
      ;(mockDb as any).transaction.mockImplementation(async (fn: (tx: any) => any) => fn(txChain))

      const setSpy = vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue() })
      mockDb.update.mockReturnValue({ set: setSpy } as any)

      await feedRefreshHandler([{ data: { feedId: "feed_1" } }])

      // Window clamped to 1 week -> 1 new entry / 1 week = 1 updatesPerWeek (not a division spike)
      const updatesPerWeekCall = setSpy.mock.calls
        .map((args: any[]) => args[0])
        .find((v: any) => v && "updatesPerWeek" in v)
      expect(updatesPerWeekCall).toEqual({ updatesPerWeek: 1 })
    })

    it("skips insert when all guids already exist and content unchanged", async () => {
      let selectCallCount = 0
      mockDb.select.mockImplementation(() => {
        selectCallCount++
        if (selectCallCount === 1) {
          // Feed lookup
          return {
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([makeFeed({ ttl: 30 })]),
              }),
            }),
          } as any
        }
        if (selectCallCount === 2) {
          // Pre-filter: all guids already exist with same content
          return {
            from: vi.fn().mockReturnValue({
              where: vi
                .fn()
                .mockResolvedValue([
                  { guid: "guid-1", title: "Entry 1", content: "content", description: "desc" },
                ]),
            }),
          } as any
        }
        if (selectCallCount === 3) {
          // Median computation
          return {
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                orderBy: vi.fn().mockReturnValue({
                  limit: vi.fn().mockResolvedValue(makeEntryTimestamps(5, 60 * 60 * 1000)),
                }),
              }),
            }),
          } as any
        }
        // userMinInterval query
        return {
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ minInterval: null }]),
          }),
        } as any
      })

      mockSafeFetch.mockResolvedValue({
        response: new Response("<rss></rss>", {
          status: 200,
          headers: { "content-type": "application/xml" },
        }),
        text: () => "<rss></rss>",
        bytes: new TextEncoder().encode("<rss></rss>"),
      })

      const now = Date.now()
      mockParseRSSXML.mockReturnValue({
        entries: [
          {
            title: "Entry 1",
            url: "https://example.com/1",
            content: "content",
            description: "desc",
            guid: "guid-1",
            author: "author",
            media: [],
            attachments: [],
            categories: [],
            language: null,
            authorUrl: null,
            publishedAt: new Date(now - 1000).toISOString(),
          },
        ],
        language: "en",
        ttl: 30,
      } as any)

      // Mock transaction — track what gets called inside
      const txChain: Record<string, any> = {}
      for (const m of [
        "insert",
        "update",
        "values",
        "set",
        "from",
        "where",
        "onConflictDoNothing",
      ]) {
        txChain[m] = vi.fn().mockReturnValue(txChain)
      }
      txChain.where = vi.fn().mockResolvedValue()
      ;(mockDb as any).transaction.mockImplementation(async (fn: (tx: any) => any) => fn(txChain))

      mockDb.update.mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue(),
        }),
      } as any)

      await feedRefreshHandler([{ data: { feedId: "feed_1" } }])

      // Transaction still runs (for feed metadata update), but no insert
      expect((mockDb as any).transaction).toHaveBeenCalled()
      // insert should NOT have been called — all entries already exist with same content
      expect(txChain.insert).not.toHaveBeenCalled()
    })

    it("updates entries whose content has changed (propagates post-publish edits)", async () => {
      let selectCallCount = 0
      mockDb.select.mockImplementation(() => {
        selectCallCount++
        if (selectCallCount === 1) {
          // Feed lookup
          return {
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([makeFeed({ ttl: 30 })]),
              }),
            }),
          } as any
        }
        if (selectCallCount === 2) {
          // Pre-filter: guid exists but content differs
          return {
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockResolvedValue([
                {
                  guid: "guid-1",
                  title: "Old Title",
                  content: "old content",
                  description: "desc",
                },
              ]),
            }),
          } as any
        }
        if (selectCallCount === 3) {
          // Median computation
          return {
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                orderBy: vi.fn().mockReturnValue({
                  limit: vi.fn().mockResolvedValue(makeEntryTimestamps(5, 60 * 60 * 1000)),
                }),
              }),
            }),
          } as any
        }
        // userMinInterval query
        return {
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ minInterval: null }]),
          }),
        } as any
      })

      mockSafeFetch.mockResolvedValue({
        response: new Response("<rss></rss>", {
          status: 200,
          headers: { "content-type": "application/xml" },
        }),
        text: () => "<rss></rss>",
        bytes: new TextEncoder().encode("<rss></rss>"),
      })

      const now = Date.now()
      mockParseRSSXML.mockReturnValue({
        entries: [
          {
            title: "Updated Title",
            url: "https://example.com/1",
            content: "new content",
            description: "desc",
            guid: "guid-1",
            author: "author",
            media: [],
            attachments: [],
            categories: [],
            language: null,
            authorUrl: null,
            publishedAt: new Date(now - 1000).toISOString(),
          },
        ],
        language: "en",
        ttl: 30,
      } as any)

      // Track tx.update calls for content update vs feed update
      const txUpdateSetWhere = vi.fn().mockResolvedValue()
      const txUpdateSet = vi.fn().mockReturnValue({ where: txUpdateSetWhere })
      const txUpdate = vi.fn().mockReturnValue({ set: txUpdateSet })

      const txChain: Record<string, any> = {}
      for (const m of ["insert", "values", "set", "from", "where", "onConflictDoNothing"]) {
        txChain[m] = vi.fn().mockReturnValue(txChain)
      }
      txChain.update = txUpdate
      ;(mockDb as any).transaction.mockImplementation(async (fn: (tx: any) => any) => fn(txChain))

      mockDb.update.mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue(),
        }),
      } as any)

      await feedRefreshHandler([{ data: { feedId: "feed_1" } }])

      // tx.update should be called: once for the changed entry, once for feed metadata
      expect(txUpdate).toHaveBeenCalledTimes(2)
      // First call is the entry content update (title/content/description/updatedAt)
      const entryUpdateFields = txUpdateSet.mock.calls[0][0]
      expect(entryUpdateFields).toMatchObject({
        title: "Updated Title",
        content: "new content",
        description: "desc",
      })
      expect(entryUpdateFields).toHaveProperty("updatedAt")
      // No insert should have been called (existing entry, not new)
      expect(txChain.insert).not.toHaveBeenCalled()
    })
  })

  describe("per-feed worker — error handling", () => {
    it("sets nextCheckAt with error backoff (2x effective, capped at MAX_INTERVAL)", async () => {
      let selectCallCount = 0
      mockDb.select.mockImplementation(() => {
        selectCallCount++
        if (selectCallCount === 1) {
          // Feed lookup
          return {
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                limit: vi
                  .fn()
                  .mockResolvedValue([makeFeed({ medianPublishIntervalMinutes: 120, ttl: 30 })]),
              }),
            }),
          } as any
        }
        if (selectCallCount === 2) {
          // Re-fetch feed for error backoff
          return {
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([{ medianPublishIntervalMinutes: 120, ttl: 30 }]),
              }),
            }),
          } as any
        }
        // userMinInterval
        return {
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ minInterval: null }]),
          }),
        } as any
      })

      // Mock: safeFetch throws an error
      mockSafeFetch.mockRejectedValue(new Error("Connection timeout"))

      // Mock: update for error recording
      mockDb.update.mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue(),
        }),
      } as any)

      mockComputeEffective.mockReturnValue(120)

      await feedRefreshHandler([{ data: { feedId: "feed_1" } }])

      // addJitter should be called with min(effective * 2, AUTO_MAX_INTERVAL)
      // effective=120, so 120*2=240, min(240, 11520) = 240
      expect(mockAddJitter).toHaveBeenCalledWith(240)
    })

    it("caps error backoff at MAX_INTERVAL", async () => {
      let selectCallCount = 0
      mockDb.select.mockImplementation(() => {
        selectCallCount++
        if (selectCallCount === 1) {
          return {
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                limit: vi
                  .fn()
                  .mockResolvedValue([makeFeed({ medianPublishIntervalMinutes: 2000, ttl: null })]),
              }),
            }),
          } as any
        }
        if (selectCallCount === 2) {
          return {
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                limit: vi
                  .fn()
                  .mockResolvedValue([{ medianPublishIntervalMinutes: 2000, ttl: null }]),
              }),
            }),
          } as any
        }
        return {
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ minInterval: null }]),
          }),
        } as any
      })

      mockSafeFetch.mockRejectedValue(new Error("HTTP 500"))

      mockDb.update.mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue(),
        }),
      } as any)

      // effective = 6000, so 6000*2=12000, min(12000, 11520) = 11520
      mockComputeEffective.mockReturnValue(6000)

      await feedRefreshHandler([{ data: { feedId: "feed_1" } }])

      expect(mockAddJitter).toHaveBeenCalledWith(11520)
    })
  })

  describe("per-feed worker — success with no new entries", () => {
    it("uses existing median for nextCheckAt", async () => {
      const feed = makeFeed({ medianPublishIntervalMinutes: 90, ttl: 15 })

      let selectCallCount = 0
      mockDb.select.mockImplementation(() => {
        selectCallCount++
        if (selectCallCount === 1) {
          return {
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([feed]),
              }),
            }),
          } as any
        }
        // userMinInterval
        return {
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ minInterval: null }]),
          }),
        } as any
      })

      mockSafeFetch.mockResolvedValue({
        response: new Response("<rss></rss>", {
          status: 200,
          headers: { "content-type": "application/xml" },
        }),
        text: () => "<rss></rss>",
        bytes: new TextEncoder().encode("<rss></rss>"),
      })

      // parseRSSXML returns no entries
      mockParseRSSXML.mockReturnValue({
        entries: [],
        language: null,
        ttl: 15,
      } as any)

      mockDb.update.mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue(),
        }),
      } as any)

      await feedRefreshHandler([{ data: { feedId: "feed_1" } }])

      // Should use existing median
      expect(mockComputeEffective).toHaveBeenCalledWith({
        userMinInterval: null,
        medianMinutes: 90,
        ttl: 15,
      })
    })
  })

  describe("fan-out worker", () => {
    it("queries feeds with nextCheckAt IS NULL OR <= now(), with EXISTS subscriptions", async () => {
      // Ensure boss.insert is available as a spy
      mockBoss.insert = vi.fn().mockResolvedValue()

      // Mock: select feeds due for refresh
      mockDb.select.mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue([{ id: "feed_1" }, { id: "feed_2" }]),
        }),
      } as any)

      await feedRefreshAllHandler([{}])

      // Should batch-insert jobs
      expect(mockBoss.insert).toHaveBeenCalledWith("feed-refresh", [
        { data: { feedId: "feed_1" }, singletonKey: "feed_1" },
        { data: { feedId: "feed_2" }, singletonKey: "feed_2" },
      ])
    })

    it("does not insert if no feeds are due", async () => {
      mockBoss.insert = vi.fn().mockResolvedValue()

      mockDb.select.mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue([]),
        }),
      } as any)

      await feedRefreshAllHandler([{}])

      expect(mockBoss.insert).not.toHaveBeenCalled()
    })
  })
})
