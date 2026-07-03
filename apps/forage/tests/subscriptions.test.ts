import { beforeEach, describe, expect, it, vi } from "vitest"

import { auth } from "../src/auth"
import { db } from "../src/db"
import app from "../src/index"
import { boss } from "../src/lib/boss"
import { makeJsonRequest, makeRequest, TEST_SESSION } from "./helpers"

const TEST_COOKIE = "better-auth.session_token=test-session-token"

// Builds a standalone tx mock (independent from the shared txChain in tests/setup.ts) so each
// `.execute()`/`.returning()` call inside `db.transaction(async (tx) => ...)` can return a
// distinct, ordered result -- needed to simulate the multi-step batched OPML import (insert
// feeds -> select ids -> select existing subs -> insert subscriptions (returning) -> increment
// subscriptionCount). Both terminal methods share the same ordered queue since each represents
// "the next step's result" regardless of which one the route code happens to call.
function makeTxMock(executeResults: unknown[][]) {
  let call = 0
  const chain: Record<string, any> = {}
  const chainMethods = [
    "insert",
    "values",
    "onConflictDoNothing",
    "onConflictDoUpdate",
    "select",
    "from",
    "where",
    "update",
    "set",
    "delete",
  ]
  for (const m of chainMethods) chain[m] = vi.fn().mockReturnValue(chain)
  const nextResult = () => Promise.resolve(executeResults[call++] ?? [])
  chain.execute = vi.fn().mockImplementation(nextResult)
  chain.returning = vi.fn().mockImplementation(nextResult)
  return chain
}

function buildOpml(entries: { url: string; title: string; category?: string }[]): string {
  const outlines = entries
    .map(
      (e) =>
        `<outline type="rss" text="${e.title}" title="${e.title}" xmlUrl="${e.url}"${
          e.category ? ` category="${e.category}"` : ""
        }/>`,
    )
    .join("")
  return `<?xml version="1.0"?><opml version="2.0"><body>${outlines}</body></opml>`
}

beforeEach(() => {
  vi.mocked(auth.api.getSession).mockResolvedValue(null)
})

// ─────────────────────────────────────────────────────────────────────────────
// GET /subscriptions
// ─────────────────────────────────────────────────────────────────────────────
describe("GET /subscriptions — List subscriptions (filtered by view/userId)", () => {
  it("happy path — returns subscription list", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const mockRow = {
      subscriptions: {
        id: "sub_1",
        userId: "user_1",
        feedId: "feed_1",
        listId: null,
        inboxId: null,
        type: "feed",
        view: 0,
        title: null,
        category: null,
        isPrivate: false,
        hideFromTimeline: null,
        refreshIntervalMinutes: 60,
        createdAt: new Date("2025-11-26T23:31:10.183Z"),
        updatedAt: new Date("2025-11-26T23:31:10.183Z"),
      },
      feeds: {
        id: "feed_1",
        url: "https://example.com/feed.xml",
        title: "Example Feed",
        description: null,
        image: null,
        siteUrl: null,
        ownerUserId: "owner1",
        errorAt: null,
        errorMessage: null,
        subscriptionCount: 0,
        updatesPerWeek: null,
        latestEntryPublishedAt: null,
        tipUserIds: null,
        updatedAt: new Date(),
        createdAt: new Date(),
      },
      lists: null,
      users: {
        id: "owner1",
        name: "Owner",
        handle: "owner",
        image: null,
        bio: "",
        website: "",
        socialLinks: {},
      },
    }
    vi.mocked(db.execute).mockResolvedValueOnce([mockRow] as any)
    const { status, body } = await makeJsonRequest("GET", "/subscriptions", {
      auth: true,
      query: { view: "0" },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(Array.isArray(body.data)).toBe(true)
    expect(body.data).toHaveLength(1)
    const item = body.data[0]
    expect(item).toMatchObject({
      userId: "user_1",
      feedId: "feed_1",
      view: 0,
      category: null,
      title: null,
      isPrivate: false,
      hideFromTimeline: null,
      refreshIntervalMinutes: 60,
      feeds: {
        type: "feed",
        id: "feed_1",
        url: "https://example.com/feed.xml",
        title: "Example Feed",
        description: null,
        siteUrl: null,
        image: null,
        errorMessage: null,
        errorAt: null,
        ownerUserId: "owner1",
      },
    })
    expect(body.data[0].feeds.owner).toEqual({
      id: "owner1",
      name: "Owner",
      handle: "owner",
      image: null,
      bio: "",
      website: "",
      socialLinks: {},
    })
  })

  it("auth failure — no session token", async () => {
    const { status } = await makeJsonRequest("GET", "/subscriptions")
    expect(status).toBe(401)
  })

  it("validation error — view out of range", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/subscriptions", {
      auth: true,
      query: { view: "99" },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Invalid query parameters" })
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// POST /subscriptions
// ─────────────────────────────────────────────────────────────────────────────
describe("POST /subscriptions — Subscribe to a feed or list", () => {
  it("happy path — subscribe by feedId", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const mockFeed = {
      id: "feed_abc123",
      url: "https://example.com/feed.xml",
      title: "Test Feed",
      description: null,
      siteUrl: null,
      image: null,
      errorMessage: null,
      errorAt: null,
      ownerUserId: null,
    }
    vi.mocked(db.execute).mockResolvedValueOnce([mockFeed] as any)
    const { status, body } = await makeJsonRequest("POST", "/subscriptions", {
      auth: true,
      body: { feedId: "feed_abc123", view: 0, isPrivate: false },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(body.feed).toBeDefined()
    expect(body.feed.type).toBe("feed")
    expect(body.list).toBeNull()
    expect(body.unread).toEqual({ feed_abc123: 0 })
  })

  it("subscribes to a new feed — increments feeds.subscriptionCount via COALESCE", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const mockFeed = {
      id: "feed_abc123",
      url: "https://example.com/feed.xml",
      title: "Test Feed",
      description: null,
      siteUrl: null,
      image: null,
      errorMessage: null,
      errorAt: null,
      ownerUserId: null,
    }
    // returning() reports a genuinely new subscription row (not an onConflictDoNothing no-op).
    // The subscriptionCount increment issues its own `.execute()` before the feed-select
    // `.execute()`, so both must be queued in call order.
    vi.mocked((db as any).returning).mockResolvedValueOnce([{ id: "sub_1" }])
    vi.mocked(db.execute)
      .mockResolvedValueOnce([] as any) // subscriptionCount increment update
      .mockResolvedValueOnce([mockFeed] as any) // select feed for response
    vi.mocked((db as any).set).mockClear()
    const { status, body } = await makeJsonRequest("POST", "/subscriptions", {
      auth: true,
      body: { feedId: "feed_abc123", view: 0, isPrivate: false },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(db.update).toHaveBeenCalled()
    const setCall = vi
      .mocked((db as any).set)
      .mock.calls.map((args: any[]) => args[0])
      .find((v: any) => v && "subscriptionCount" in v)
    expect(setCall).toBeDefined()
  })

  it("re-subscribing to an already-subscribed feed (conflict no-op) does not increment subscriptionCount", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const mockFeed = {
      id: "feed_abc123",
      url: "https://example.com/feed.xml",
      title: "Test Feed",
      description: null,
      siteUrl: null,
      image: null,
      errorMessage: null,
      errorAt: null,
      ownerUserId: null,
    }
    // onConflictDoNothing hit -- returning() reports no rows inserted, so no subsequent
    // subscriptionCount `.execute()` call is issued; only the feed-select `.execute()` remains.
    vi.mocked((db as any).returning).mockResolvedValueOnce([])
    vi.mocked(db.execute).mockResolvedValueOnce([mockFeed] as any)
    vi.mocked((db as any).set).mockClear()
    const { status, body } = await makeJsonRequest("POST", "/subscriptions", {
      auth: true,
      body: { feedId: "feed_abc123", view: 0, isPrivate: false },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    const setCall = vi
      .mocked((db as any).set)
      .mock.calls.map((args: any[]) => args[0])
      .find((v: any) => v && "subscriptionCount" in v)
    expect(setCall).toBeUndefined()
  })

  it("happy path — subscribe by URL with category", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const mockFeed = {
      id: "feed_new",
      url: "https://example.com/feed.xml",
      title: "Example Feed",
      description: null,
      siteUrl: null,
      image: null,
      errorMessage: null,
      errorAt: null,
      ownerUserId: null,
    }
    vi.mocked(db.execute)
      .mockResolvedValueOnce([] as any) // existing feed lookup: none
      .mockResolvedValueOnce([] as any) // insert feed
      .mockResolvedValueOnce([mockFeed] as any) // select feed for response
    const { status, body } = await makeJsonRequest("POST", "/subscriptions", {
      auth: true,
      body: {
        url: "https://example.com/feed.xml",
        view: 1,
        isPrivate: true,
        category: "Tech",
        title: "Example Feed",
      },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(body.feed).toBeDefined()
    expect(body.feed.type).toBe("feed")
    expect(body.list).toBeNull()
    expect(Object.values(body.unread)).toEqual([0])
  })

  it("happy path — subscribe by URL persists parsed RSS <ttl> onto the new feed row", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { safeFetch: safeFetchMock } = await import("../src/lib/safe-fetch")
    const rssXml =
      '<?xml version="1.0"?><rss><channel><title>Feed</title><ttl>90</ttl></channel></rss>'
    vi.mocked(safeFetchMock).mockResolvedValueOnce({
      response: new Response(rssXml, { status: 200 }),
      text: () => rssXml,
      bytes: new TextEncoder().encode(rssXml),
    })
    const mockFeed = {
      id: "feed_new_ttl",
      url: "https://example.com/ttlfeed.xml",
      title: "Feed",
      description: null,
      siteUrl: null,
      image: null,
      errorMessage: null,
      errorAt: null,
      ownerUserId: null,
    }
    vi.mocked(db.execute)
      .mockResolvedValueOnce([] as any) // existing feed lookup: none
      .mockResolvedValueOnce([] as any) // insert feed
      .mockResolvedValueOnce([mockFeed] as any) // select feed for response

    const { status, body } = await makeJsonRequest("POST", "/subscriptions", {
      auth: true,
      body: { url: "https://example.com/ttlfeed.xml", view: 0, isPrivate: false },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)

    const feedInsertCall = vi
      .mocked((db as any).values)
      .mock.calls.map((args: any[]) => args[0])
      .find((v: any) => v && v.url === "https://example.com/ttlfeed.xml")
    expect(feedInsertCall).toMatchObject({ ttl: 90 })
  })

  it("auth failure — no session token", async () => {
    const { status } = await makeJsonRequest("POST", "/subscriptions", {
      body: { feedId: "feed_abc123", view: 0, isPrivate: false },
    })
    expect(status).toBe(401)
  })

  it("validation error — missing required field `view`", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/subscriptions", {
      auth: true,
      body: { feedId: "feed_abc123", isPrivate: false },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Invalid request body" })
  })

  it("validation error — missing required field `isPrivate`", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/subscriptions", {
      auth: true,
      body: { feedId: "feed_abc123", view: 0 },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Invalid request body" })
  })

  it("happy path — subscribe with a valid refreshIntervalMinutes", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const mockFeed = {
      id: "feed_abc123",
      url: "https://example.com/feed.xml",
      title: "Test Feed",
      description: null,
      siteUrl: null,
      image: null,
      errorMessage: null,
      errorAt: null,
      ownerUserId: null,
    }
    vi.mocked(db.execute).mockResolvedValueOnce([mockFeed] as any)
    const { status, body } = await makeJsonRequest("POST", "/subscriptions", {
      auth: true,
      body: { feedId: "feed_abc123", view: 0, isPrivate: false, refreshIntervalMinutes: 60 },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
  })

  it("validation error — refreshIntervalMinutes not in ALLOWED_INTERVALS", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/subscriptions", {
      auth: true,
      body: { feedId: "feed_abc123", view: 0, isPrivate: false, refreshIntervalMinutes: 45 },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Invalid request body" })
  })

  it("happy path — refreshIntervalMinutes omitted defaults to Auto (null)", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const mockFeed = {
      id: "feed_abc123",
      url: "https://example.com/feed.xml",
      title: "Test Feed",
      description: null,
      siteUrl: null,
      image: null,
      errorMessage: null,
      errorAt: null,
      ownerUserId: null,
    }
    vi.mocked(db.execute).mockResolvedValueOnce([mockFeed] as any)
    const { status, body } = await makeJsonRequest("POST", "/subscriptions", {
      auth: true,
      body: { feedId: "feed_abc123", view: 0, isPrivate: false },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// PATCH /subscriptions
// ─────────────────────────────────────────────────────────────────────────────
describe("PATCH /subscriptions — Update subscription settings", () => {
  it("happy path — update category and view", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const mockSub = {
      id: "sub_abc",
      userId: "test-user-id",
      feedId: "feed_abc123",
      listId: null,
      inboxId: null,
      type: "feed",
      view: 2,
      category: "Science",
      title: null,
      isPrivate: false,
      hideFromTimeline: null,
      createdAt: new Date("2026-06-28T00:00:00.000Z"),
      updatedAt: new Date("2026-06-28T00:00:00.000Z"),
    }
    vi.mocked(db.execute)
      .mockResolvedValueOnce([] as any) // update query
      .mockResolvedValueOnce([mockSub] as any) // select after update
    const { status, body } = await makeJsonRequest("PATCH", "/subscriptions", {
      auth: true,
      body: { feedId: "feed_abc123", view: 2, category: "Science" },
    })
    expect(status).toBe(200)
    // SDK: SubscriptionUpdateResponse = StructuredSuccessResponse<SubscriptionModel>
    expect(body).toMatchObject({
      code: 0,
      data: expect.objectContaining({ feedId: "feed_abc123", view: 2, category: "Science" }),
    })
  })

  it("happy path — update list subscription title", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const mockSub = {
      id: "sub_xyz",
      userId: "test-user-id",
      feedId: null,
      listId: "list_xyz789",
      inboxId: null,
      type: "list",
      view: 0,
      category: null,
      title: "My Custom Title",
      isPrivate: true,
      hideFromTimeline: null,
      createdAt: new Date("2026-06-28T00:00:00.000Z"),
      updatedAt: new Date("2026-06-28T00:00:00.000Z"),
    }
    vi.mocked(db.execute)
      .mockResolvedValueOnce([] as any) // update query
      .mockResolvedValueOnce([mockSub] as any) // select after update
    const { status, body } = await makeJsonRequest("PATCH", "/subscriptions", {
      auth: true,
      body: { listId: "list_xyz789", title: "My Custom Title", isPrivate: true },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({
      code: 0,
      data: expect.objectContaining({ listId: "list_xyz789", title: "My Custom Title" }),
    })
  })

  it("auth failure — no session token", async () => {
    const { status } = await makeJsonRequest("PATCH", "/subscriptions", {
      body: { feedId: "feed_abc123", view: 2 },
    })
    expect(status).toBe(401)
  })

  it("validation error — view out of valid range", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("PATCH", "/subscriptions", {
      auth: true,
      body: { feedId: "feed_abc123", view: 8 },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Invalid request body" })
  })

  it("happy path — update refreshIntervalMinutes to a valid value", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const mockSub = {
      id: "sub_abc",
      userId: "test-user-id",
      feedId: "feed_abc123",
      listId: null,
      inboxId: null,
      type: "feed",
      view: 0,
      category: null,
      title: null,
      isPrivate: false,
      hideFromTimeline: null,
      refreshIntervalMinutes: 120,
      createdAt: new Date("2026-06-28T00:00:00.000Z"),
      updatedAt: new Date("2026-06-28T00:00:00.000Z"),
    }
    vi.mocked(db.execute)
      .mockResolvedValueOnce([] as any) // update query
      .mockResolvedValueOnce([mockSub] as any) // select after update
    const { status, body } = await makeJsonRequest("PATCH", "/subscriptions", {
      auth: true,
      body: { feedId: "feed_abc123", refreshIntervalMinutes: 120 },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({
      code: 0,
      data: expect.objectContaining({ refreshIntervalMinutes: 120 }),
    })
  })

  it("happy path — clear refreshIntervalMinutes back to Auto (null)", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const mockSub = {
      id: "sub_abc",
      userId: "test-user-id",
      feedId: "feed_abc123",
      listId: null,
      inboxId: null,
      type: "feed",
      view: 0,
      category: null,
      title: null,
      isPrivate: false,
      hideFromTimeline: null,
      refreshIntervalMinutes: null,
      createdAt: new Date("2026-06-28T00:00:00.000Z"),
      updatedAt: new Date("2026-06-28T00:00:00.000Z"),
    }
    vi.mocked(db.execute)
      .mockResolvedValueOnce([] as any) // update query
      .mockResolvedValueOnce([mockSub] as any) // select after update
    const { status, body } = await makeJsonRequest("PATCH", "/subscriptions", {
      auth: true,
      body: { feedId: "feed_abc123", refreshIntervalMinutes: null },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({
      code: 0,
      data: expect.objectContaining({ refreshIntervalMinutes: null }),
    })
  })

  it("validation error — refreshIntervalMinutes not in ALLOWED_INTERVALS", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("PATCH", "/subscriptions", {
      auth: true,
      body: { feedId: "feed_abc123", refreshIntervalMinutes: 45 },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Invalid request body" })
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /subscriptions
// ─────────────────────────────────────────────────────────────────────────────
describe("DELETE /subscriptions — Unsubscribe from feed(s) or list", () => {
  it("happy path — unsubscribe from single feed", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("DELETE", "/subscriptions", {
      auth: true,
      body: { feedIdList: ["feed_abc123"] },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: null })
  })

  it("happy path — unsubscribe from list", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("DELETE", "/subscriptions", {
      auth: true,
      body: { listId: "list_xyz789" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: null })
  })

  it("unsubscribing from a feed decrements feeds.subscriptionCount (floored at 0)", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    // returning() reports which subscriptions were actually deleted
    vi.mocked((db as any).returning).mockResolvedValueOnce([{ feedId: "feed_abc123" }])
    vi.mocked((db as any).set).mockClear()
    const { status, body } = await makeJsonRequest("DELETE", "/subscriptions", {
      auth: true,
      body: { feedIdList: ["feed_abc123"] },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: null })
    expect(db.update).toHaveBeenCalled()
    const setCall = vi
      .mocked((db as any).set)
      .mock.calls.map((args: any[]) => args[0])
      .find((v: any) => v && "subscriptionCount" in v)
    expect(setCall).toBeDefined()
  })

  it("unsubscribing when no rows were actually deleted does not touch subscriptionCount", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked((db as any).returning).mockResolvedValueOnce([])
    vi.mocked((db as any).set).mockClear()
    const { status, body } = await makeJsonRequest("DELETE", "/subscriptions", {
      auth: true,
      body: { feedIdList: ["feed_not_subscribed"] },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: null })
    const setCall = vi
      .mocked((db as any).set)
      .mock.calls.map((args: any[]) => args[0])
      .find((v: any) => v && "subscriptionCount" in v)
    expect(setCall).toBeUndefined()
  })

  it("auth failure — no session token", async () => {
    const { status } = await makeJsonRequest("DELETE", "/subscriptions", {
      body: { feedIdList: ["feed_abc123"] },
    })
    expect(status).toBe(401)
  })

  it("validation error — feedIdList must be array of strings", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("DELETE", "/subscriptions", {
      auth: true,
      body: { feedIdList: [123, 456] },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Invalid request body" })
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// PATCH /subscriptions/batch
// ─────────────────────────────────────────────────────────────────────────────
describe("PATCH /subscriptions/batch — Batch update multiple subscriptions", () => {
  it("happy path — batch update category and view", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("PATCH", "/subscriptions/batch", {
      auth: true,
      body: { feedIds: ["feed_1", "feed_2", "feed_3"], category: "Technology", view: 0 },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: null })
  })

  it("happy path — batch update with null category (clear category)", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("PATCH", "/subscriptions/batch", {
      auth: true,
      body: { feedIds: ["feed_1", "feed_2"], category: null, view: 1 },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: null })
  })

  it("auth failure — no session token", async () => {
    const { status } = await makeJsonRequest("PATCH", "/subscriptions/batch", {
      body: { feedIds: ["feed_1"], view: 0 },
    })
    expect(status).toBe(401)
  })

  it("validation error — feedIds exceeds max of 500", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("PATCH", "/subscriptions/batch", {
      auth: true,
      body: {
        feedIds: Array.from({ length: 501 }, (_, i) => `feed_${i}`),
        view: 0,
      },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Invalid request body" })
  })

  it("validation error — missing required field `view`", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("PATCH", "/subscriptions/batch", {
      auth: true,
      body: { feedIds: ["feed_1"] },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Invalid request body" })
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// POST /subscriptions/parse-opml
// ─────────────────────────────────────────────────────────────────────────────
describe("POST /subscriptions/parse-opml — Parse OPML file (raw ArrayBuffer) and return parsed subscriptions", () => {
  it("happy path — valid OPML ArrayBuffer parsed successfully", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const opml = `<?xml version="1.0"?><opml version="2.0"><head><title>T</title></head><body><outline type="rss" text="Feed A" title="Feed A" xmlUrl="https://a.com/feed.xml" htmlUrl="https://a.com"/></body></opml>`
    const buf = new TextEncoder().encode(opml).buffer
    const res = await app.request("/subscriptions/parse-opml", {
      method: "POST",
      body: buf,
      headers: { "content-type": "application/xml", cookie: TEST_COOKIE },
    })
    const body = await res.json()
    expect(res.status).toBe(200)
    expect(body).toMatchObject({
      code: 0,
      data: expect.objectContaining({
        subscriptions: expect.any(Array),
      }),
    })
    expect(body.data.subscriptions[0].url).toBe("https://a.com/feed.xml")
  })

  it("auth failure — no session token", async () => {
    const { status } = await makeJsonRequest("POST", "/subscriptions/parse-opml", {
      headers: { "Content-Type": "application/octet-stream" },
      body: "<opml>...</opml>",
    })
    expect(status).toBe(401)
  })

  it("validation error — empty body", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const res = await makeRequest("POST", "/subscriptions/parse-opml", {
      auth: true,
      headers: { "Content-Type": "application/octet-stream" },
    })
    expect(res.status).toBe(400)
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// POST /subscriptions/import
// ─────────────────────────────────────────────────────────────────────────────
describe("POST /subscriptions/import — Import subscriptions from OPML (FormData with file + selected items)", () => {
  beforeEach(() => {
    // The shared boss mock in tests/setup.ts doesn't stub `insert` (only used by the
    // feed-refresh-all worker, which never runs directly in tests) -- provide a fresh mock here.
    ;(boss as any).insert = vi.fn().mockResolvedValue(null)
  })

  it("happy path — imports new feeds, schedules refresh via batched boss.insert", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const opml = buildOpml([
      { url: "https://a.com/feed.xml", title: "Feed A", category: "Tech" },
      { url: "https://b.com/feed.xml", title: "Feed B" },
    ])
    const tx = makeTxMock([
      [], // 1. insert feeds
      [
        { id: "feed_a", url: "https://a.com/feed.xml" },
        { id: "feed_b", url: "https://b.com/feed.xml" },
      ], // 2. select feed ids by url
      [], // 3. select existing subscriptions (none)
      [{ feedId: "feed_a" }, { feedId: "feed_b" }], // 4. insert subscriptions (returning)
      [], // 5. subscriptionCount increment update
    ])
    vi.mocked(db.transaction).mockImplementationOnce(async (fn: any) => fn(tx))

    const formData = new FormData()
    formData.append("file", new Blob([opml], { type: "text/xml" }), "subscriptions.opml")
    const res = await makeRequest("POST", "/subscriptions/import", { auth: true, body: formData })
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body).toMatchObject({
      code: 0,
      data: {
        successfulItems: ["https://a.com/feed.xml", "https://b.com/feed.xml"],
        conflictItems: [],
        parsedErrorItems: [],
      },
    })
    expect(boss.insert).toHaveBeenCalledWith("feed-refresh", [
      { data: { feedId: "feed_a" }, singletonKey: "feed_a" },
      { data: { feedId: "feed_b" }, singletonKey: "feed_b" },
    ])
    // Analytics: subscriptionCount incremented for both feeds that gained a subscriber
    const setCall = tx.set.mock.calls
      .map((args: any[]) => args[0])
      .find((v: any) => v && "subscriptionCount" in v)
    expect(setCall).toBeDefined()
  })

  it("conflict — already-subscribed feed is reported and not re-enqueued", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const opml = buildOpml([{ url: "https://a.com/feed.xml", title: "Feed A" }])
    const tx = makeTxMock([
      [], // 1. insert feeds
      [{ id: "feed_a", url: "https://a.com/feed.xml" }], // 2. select feed ids by url
      [{ feedId: "feed_a" }], // 3. already subscribed
      // no step 4: newSubs is empty, so no insert chunk is issued
    ])
    vi.mocked(db.transaction).mockImplementationOnce(async (fn: any) => fn(tx))

    const formData = new FormData()
    formData.append("file", new Blob([opml], { type: "text/xml" }), "subscriptions.opml")
    const res = await makeRequest("POST", "/subscriptions/import", { auth: true, body: formData })
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body).toMatchObject({
      code: 0,
      data: {
        successfulItems: [],
        conflictItems: ["https://a.com/feed.xml"],
        parsedErrorItems: [],
      },
    })
    expect(boss.insert).not.toHaveBeenCalled()
  })

  it("guard — feed id resolution returning empty is reported as parsedErrorItems, not an inArray crash", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const opml = buildOpml([{ url: "https://a.com/feed.xml", title: "Feed A" }])
    const tx = makeTxMock([
      [], // 1. insert feeds
      [], // 2. select feed ids by url returns nothing (unexpected, defensive path)
    ])
    vi.mocked(db.transaction).mockImplementationOnce(async (fn: any) => fn(tx))

    const formData = new FormData()
    formData.append("file", new Blob([opml], { type: "text/xml" }), "subscriptions.opml")
    const res = await makeRequest("POST", "/subscriptions/import", { auth: true, body: formData })
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body).toMatchObject({
      code: 0,
      data: {
        successfulItems: [],
        conflictItems: [],
        parsedErrorItems: ["https://a.com/feed.xml"],
      },
    })
    expect(boss.insert).not.toHaveBeenCalled()
  })

  it("transaction failure — rolls back and reports all requested URLs as parsedErrorItems", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const opml = buildOpml([{ url: "https://a.com/feed.xml", title: "Feed A" }])
    vi.mocked(db.transaction).mockImplementationOnce(async () => {
      throw new Error("connection lost")
    })

    const formData = new FormData()
    formData.append("file", new Blob([opml], { type: "text/xml" }), "subscriptions.opml")
    const res = await makeRequest("POST", "/subscriptions/import", { auth: true, body: formData })
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body).toMatchObject({
      code: 0,
      data: {
        successfulItems: [],
        conflictItems: [],
        parsedErrorItems: ["https://a.com/feed.xml"],
      },
    })
    expect(boss.insert).not.toHaveBeenCalled()
  })

  it("happy path — import selected OPML items", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const formData = new FormData()
    formData.append("file", new Blob(["<opml/>"], { type: "text/xml" }), "subscriptions.opml")
    formData.append("items", JSON.stringify(["https://example.com/feed.xml"]))
    const res = await makeRequest("POST", "/subscriptions/import", {
      auth: true,
      body: formData,
    })
    const body = await res.json().catch(() => null)
    expect(res.status).toBe(200)
    expect(body).toMatchObject({
      code: 0,
      data: expect.objectContaining({
        successfulItems: expect.any(Array),
        conflictItems: expect.any(Array),
        parsedErrorItems: expect.any(Array),
      }),
    })
  })

  it("auth failure — no session token", async () => {
    const formData = new FormData()
    formData.append("file", new Blob(["<opml/>"], { type: "text/xml" }), "subscriptions.opml")
    formData.append("items", JSON.stringify([]))
    const res = await makeRequest("POST", "/subscriptions/import", {
      body: formData,
    })
    expect(res.status).toBe(401)
  })

  it("validation error — missing `file` field in FormData", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const formData = new FormData()
    formData.append("items", JSON.stringify(["https://example.com/feed.xml"]))
    const res = await makeRequest("POST", "/subscriptions/import", {
      auth: true,
      body: formData,
    })
    expect(res.status).toBe(400)
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// GET /subscriptions/export
// ─────────────────────────────────────────────────────────────────────────────
describe("GET /subscriptions/export — Export subscriptions as OPML file", () => {
  it("happy path — returns raw OPML XML", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const res = await makeRequest("GET", "/subscriptions/export", { auth: true })
    expect(res.status).toBe(200)
    expect(res.headers.get("content-type")).toMatch(/text\/xml/)
    const text = await res.text()
    expect(text).toContain("<opml")
  })

  it("auth failure — no session token", async () => {
    const res = await makeRequest("GET", "/subscriptions/export")
    expect(res.status).toBe(401)
  })
})
