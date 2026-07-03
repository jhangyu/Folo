import { beforeEach, describe, expect, it, vi } from "vitest"

import { auth } from "../src/auth"
import { db } from "../src/db"
import { makeJsonRequest, TEST_SESSION } from "./helpers"

beforeEach(() => {
  vi.mocked(auth.api.getSession).mockResolvedValue(null)
})

// ─────────────────────────────────────────────────────────────────────────────
// GET /feeds
// ─────────────────────────────────────────────────────────────────────────────
describe("GET /feeds — Get feed by ID or URL", () => {
  it("happy path — returns feed and analytics when queried by id", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const nextCheckAt = new Date("2026-07-03T12:00:00.000Z")
    vi.mocked(db.execute).mockResolvedValueOnce([
      {
        id: "feed_abc123",
        url: "https://example.com/feed",
        title: "Test Feed",
        subscriptionCount: 5,
        updatesPerWeek: 3,
        latestEntryPublishedAt: new Date(),
        medianPublishIntervalMinutes: 45,
        nextCheckAt,
      },
    ] as any)
    const { status, body } = await makeJsonRequest("GET", "/feeds", {
      auth: true,
      query: { id: "feed_abc123" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
    expect(body.data).toHaveProperty("feed")
    expect(body.data).toHaveProperty("analytics")
    expect(body.data.analytics).toMatchObject({
      updatesPerWeek: expect.any(Number),
      subscriptionCount: expect.any(Number),
    })
    // Informational adaptive-scheduling fields (rev2 §6) surfaced read-only on the feed detail row
    expect(body.data.feed).toMatchObject({
      medianPublishIntervalMinutes: 45,
      nextCheckAt: nextCheckAt.toISOString(),
    })
  })

  it("happy path — returns feed and analytics when queried by url", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked(db.execute).mockResolvedValueOnce([
      {
        id: "feed_xyz",
        url: "https://example.com/feed.xml",
        title: "Test Feed URL",
        subscriptionCount: 2,
        updatesPerWeek: 1,
        latestEntryPublishedAt: null,
      },
    ] as any)
    const { status, body } = await makeJsonRequest("GET", "/feeds", {
      auth: true,
      query: { url: "https://example.com/feed.xml" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
    expect(body.data).toHaveProperty("feed")
    expect(body.data).toHaveProperty("analytics")
    expect(body.data.analytics).toMatchObject({
      updatesPerWeek: expect.any(Number),
      subscriptionCount: expect.any(Number),
    })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("GET", "/feeds", {
      query: { id: "feed_abc123" },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — missing both id and url returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/feeds", {
      auth: true,
      query: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Either id or url is required" })
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// GET /feeds/analytics
// ─────────────────────────────────────────────────────────────────────────────
describe("POST /feeds/analytics — Get analytics for multiple feeds by their IDs", () => {
  it("happy path — returns analytics map for given feed ids", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/feeds/analytics", {
      auth: true,
      body: { id: ["feed_abc123", "feed_def456"] },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: { analytics: expect.any(Object) } })
  })

  it("happy path — array of ids returns analytics map", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/feeds/analytics", {
      auth: true,
      body: { id: ["feed_abc123"] },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: { analytics: expect.any(Object) } })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("POST", "/feeds/analytics", {
      body: { id: ["feed_abc123"] },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — missing id field in body returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/feeds/analytics", {
      auth: true,
      body: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "id is required" })
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// POST /feeds/refresh
// ─────────────────────────────────────────────────────────────────────────────
describe("GET /feeds/refresh — Trigger a feed re-crawl by ID", () => {
  it("happy path — enqueues refresh job and returns confirmation", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked((db as any).execute).mockResolvedValueOnce([{ id: "feed_123" }])
    const { status, body } = await makeJsonRequest("GET", "/feeds/refresh", {
      auth: true,
      query: { id: "feed_abc123" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
    expect(body.data).toHaveProperty("jobId")
    expect(body.data).toHaveProperty("status", "queued")
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("GET", "/feeds/refresh", {
      query: { id: "feed_abc123" },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — missing id in query returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/feeds/refresh", {
      auth: true,
      query: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "id is required" })
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// POST /feeds/reset
// ─────────────────────────────────────────────────────────────────────────────
describe("GET /feeds/reset — Reset a feed by clearing its entries", () => {
  it("happy path — clears feed entries and returns confirmation", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked((db as any).execute).mockResolvedValueOnce([
      { id: "feed_abc123", ownerUserId: "test-user-id" },
    ])
    const { status, body } = await makeJsonRequest("GET", "/feeds/reset", {
      auth: true,
      query: { id: "feed_abc123" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: null })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("GET", "/feeds/reset", {
      query: { id: "feed_abc123" },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — missing id in query returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/feeds/reset", {
      auth: true,
      query: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "id is required" })
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// GET /feeds/claim/message
// ─────────────────────────────────────────────────────────────────────────────
describe("GET /feeds/claim/message — Get the ownership verification challenge message for a feed", () => {
  it("happy path — returns content, description, json and xml challenge strings for feedId", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/feeds/claim/message", {
      auth: true,
      query: { feedId: "feed_abc123" },
    })
    expect(status).toBe(200)
    const expectedJson = '{"follow_challenge":{"userId":"test-user-id","feedId":"feed_abc123"}}'
    expect(body).toMatchObject({
      code: 0,
      data: expect.objectContaining({
        content: expectedJson,
        description: expect.any(String),
        json: expectedJson,
        xml: "<follow_challenge><userId>test-user-id</userId><feedId>feed_abc123</feedId></follow_challenge>",
      }),
    })
    expect(body.data.description.length).toBeGreaterThan(0)
  })

  it("happy path — XML-encodes special characters in feedId", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const feedId = "feed_<special>&'\""
    const { status, body } = await makeJsonRequest("GET", "/feeds/claim/message", {
      auth: true,
      query: { feedId },
    })
    expect(status).toBe(200)
    const expectedJson = JSON.stringify({ follow_challenge: { userId: "test-user-id", feedId } })
    expect(body).toMatchObject({
      code: 0,
      data: expect.objectContaining({
        content: expectedJson,
        description: expect.any(String),
        json: expectedJson,
        xml: "<follow_challenge><userId>test-user-id</userId><feedId>feed_&lt;special&gt;&amp;&apos;&quot;</feedId></follow_challenge>",
      }),
    })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("GET", "/feeds/claim/message", {
      query: { feedId: "feed_abc123" },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — missing feedId returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/feeds/claim/message", {
      auth: true,
      query: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "feedId is required" })
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// POST /feeds/claim/challenge
// ─────────────────────────────────────────────────────────────────────────────
describe("POST /feeds/claim/challenge — Submit an ownership claim challenge to claim a feed", () => {
  it("happy path — verifies challenge and returns confirmation", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked((db as any).execute).mockResolvedValueOnce([
      { id: "feed_abc123", url: "https://example.com/feed.xml", ownerUserId: null },
    ])
    const { safeFetch: safeFetchMock } = await import("../src/lib/safe-fetch")
    const challengeContent = JSON.stringify({
      follow_challenge: { userId: "test-user-id", feedId: "feed_abc123" },
    })
    vi.mocked(safeFetchMock).mockResolvedValueOnce({
      response: new Response(challengeContent, { status: 200 }),
      text: () => challengeContent,
      bytes: new TextEncoder().encode(challengeContent),
    })
    const { status, body } = await makeJsonRequest("POST", "/feeds/claim/challenge", {
      auth: true,
      body: { feedId: "feed_abc123" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: null })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("POST", "/feeds/claim/challenge", {
      body: { feedId: "feed_abc123" },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — missing feedId in body returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/feeds/claim/challenge", {
      auth: true,
      body: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "feedId is required" })
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// GET /feeds/claim/list
// ─────────────────────────────────────────────────────────────────────────────
describe("GET /feeds/claim/list — List all feeds claimed by the authenticated user", () => {
  it("happy path — returns array of claimed feeds with { feed, subscriptionCount, tipAmount } shape", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked(db.execute).mockResolvedValueOnce([
      {
        id: "feed_abc123",
        title: "My Claimed Feed",
        url: "https://example.com/feed.xml",
        subscriptionCount: 7,
      },
    ] as any)
    const { status, body } = await makeJsonRequest("GET", "/feeds/claim/list", {
      auth: true,
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: expect.any(Array) })
    expect(body.data).toHaveLength(1)
    expect(body.data[0]).toMatchObject({
      feed: { id: "feed_abc123", title: "My Claimed Feed", url: "https://example.com/feed.xml" },
      subscriptionCount: 7,
      tipAmount: 0,
    })
  })

  it("happy path — returns empty array when user has no claimed feeds", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/feeds/claim/list", {
      auth: true,
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: [] })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("GET", "/feeds/claim/list")
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })
})
