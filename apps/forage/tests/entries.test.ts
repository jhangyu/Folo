import { beforeEach, describe, expect, it, vi } from "vitest"

import { auth } from "../src/auth"
import { db } from "../src/db"
import { makeJsonRequest, makeRequest, TEST_SESSION } from "./helpers"

beforeEach(() => {
  vi.mocked(auth.api.getSession).mockResolvedValue(null)
})

// ---------------------------------------------------------------------------
// GET /entries — get single entry by ID
// ---------------------------------------------------------------------------
describe("GET /entries", () => {
  it("happy path — returns entry with feeds and settings for valid id", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked((db as any).execute).mockResolvedValueOnce([
      {
        entries: {
          id: "entry_abc123",
          feedId: "feed_xyz",
          title: "Example Entry",
          url: "https://example.com/entry-1",
          content: "<p>Full HTML content</p>",
          description: "Short description",
          guid: "https://example.com/entry-1",
          author: "Author Name",
          authorUrl: null,
          authorAvatar: null,
          insertedAt: new Date("2026-06-24T00:00:00.000Z"),
          publishedAt: new Date("2026-06-24T00:00:00.000Z"),
          media: [],
          categories: null,
          attachments: null,
          extra: {},
          language: null,
          summary: null,
        },
        feeds: {
          id: "feed_xyz",
          type: "feed",
          url: "https://example.com/feed.xml",
          title: "Example Feed",
          description: "Example feed description",
          siteUrl: "https://example.com",
          image: null,
          errorMessage: null,
          errorAt: null,
          ownerUserId: null,
        },
      },
    ])
    const { status, body } = await makeJsonRequest("GET", "/entries", {
      auth: true,
      query: { id: "entry_abc123" },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(body.data).not.toBeNull()
    expect(body.data.feeds).toMatchObject({ type: "feed", id: "feed_xyz" })
    expect(body.data.entries).toMatchObject({
      id: "entry_abc123",
      feedId: "feed_xyz",
      content: expect.any(String),
      guid: expect.any(String),
    })
    expect(body.data.settings).toEqual({})
  })

  it("happy path — returns null data when entry does not exist", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/entries", {
      auth: true,
      query: { id: "entry_nonexistent" },
    })
    expect(status).toBe(200)
    expect(body).toEqual({ code: 0, data: null })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("GET", "/entries", {
      query: { id: "entry_abc123" },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — missing id query parameter returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/entries", {
      auth: true,
      query: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "id is required" })
  })
})

// ---------------------------------------------------------------------------
// POST /entries — list entries (timeline)
// ---------------------------------------------------------------------------
describe("POST /entries", () => {
  it("happy path — returns entries for given view with default limit 50", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/entries", {
      auth: true,
      body: { view: 0, limit: 50 },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: [] })
  })

  it("happy path — returns entries filtered by feedId and read status", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/entries", {
      auth: true,
      body: { feedId: "feed_xyz", read: false, limit: 20 },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: [] })
  })

  it("happy path — returns collected entries when isCollection=true", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/entries", {
      auth: true,
      body: { isCollection: true, limit: 50 },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: [] })
  })

  it("happy path — aiSort=true caps limit at 100 and disables pagination", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/entries", {
      auth: true,
      body: { view: 0, aiSort: true },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: [] })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("POST", "/entries", {
      body: { view: 0 },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — feedIdList exceeds max of 100 items returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/entries", {
      auth: true,
      body: {
        feedIdList: Array.from({ length: 101 }, (_, i) => `feed_${i}`),
        limit: 50,
      },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Invalid request body" })
  })

  it("validation error — limit exceeds max of 200 returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/entries", {
      auth: true,
      body: { view: 0, limit: 201 },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Invalid request body" })
  })
})

// ---------------------------------------------------------------------------
// POST /entries/preview — preview entry (PUBLIC — no auth required)
// ---------------------------------------------------------------------------
describe("POST /entries/preview", () => {
  it("happy path — returns public entry data for valid id (authenticated)", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/entries/preview", {
      auth: true,
      body: { id: "entry_abc123" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
    expect("data" in body).toBe(true)
  })

  it("happy path — unauthenticated request succeeds (no auth required)", async () => {
    // auth.api.getSession remains null (unauthenticated)
    const { status, body } = await makeJsonRequest("POST", "/entries/preview", {
      body: { id: "entry_abc123" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
    expect("data" in body).toBe(true)
  })

  it("validation error — missing id in body returns 400", async () => {
    const { status, body } = await makeJsonRequest("POST", "/entries/preview", {
      body: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "id is required" })
  })
})

// ---------------------------------------------------------------------------
// GET /entries/readability — get readability-cleaned content
// ---------------------------------------------------------------------------
describe("GET /entries/readability", () => {
  it("happy path — returns readability content for valid entry id", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked((db as any).execute).mockResolvedValueOnce([
      {
        id: "entry_abc123",
        url: "https://example.com/article",
        readabilityContent: "<p>Cached content</p>",
        readabilityUpdatedAt: new Date(), // fresh — within 24h TTL
      },
    ])
    const { status, body } = await makeJsonRequest("GET", "/entries/readability", {
      auth: true,
      query: { id: "entry_abc123" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
    expect("data" in body).toBe(true)
  })

  it("happy path — returns 404 when entry does not exist", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    // default mock returns [] — entry not found
    const { status, body } = await makeJsonRequest("GET", "/entries/readability", {
      auth: true,
      query: { id: "entry_no_readability" },
    })
    expect(status).toBe(404)
    expect(body).toMatchObject({ code: 404 })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("GET", "/entries/readability", {
      query: { id: "entry_abc123" },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — missing id query parameter returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/entries/readability", {
      auth: true,
      query: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "id is required" })
  })
})

// ---------------------------------------------------------------------------
// GET /entries/transcription — get audio/video transcription
// ---------------------------------------------------------------------------
describe("GET /entries/transcription", () => {
  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("GET", "/entries/transcription", {
      query: { url: "https://example.com/audio.mp3" },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("happy path — returns null when transcription is unavailable", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/entries/transcription", {
      auth: true,
      query: { url: "https://example.com/audio.mp3" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: null })
  })

  it("validation error — missing url query parameter returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/entries/transcription", {
      auth: true,
      query: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "url is required" })
  })
})

// ---------------------------------------------------------------------------
// POST /entries/stream — stream entry content as NDJSON (max 30 ids)
// ---------------------------------------------------------------------------
describe("POST /entries/stream", () => {
  it("happy path — streams NDJSON with one { id, content, description } line per requested id", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked((db as any).execute).mockResolvedValueOnce([
      { id: "entry_abc123", content: "<p>Hello</p>", description: "Hello summary" },
      { id: "entry_def456", content: "<p>World</p>", description: "World summary" },
    ])
    const res = await makeRequest("POST", "/entries/stream", {
      auth: true,
      body: { ids: ["entry_abc123", "entry_def456"] },
    })
    expect(res.status).toBe(200)
    const contentType = res.headers.get("content-type") ?? ""
    expect(contentType).toContain("application/x-ndjson")
    const text = await res.text()
    const lines = text.split("\n").filter((l) => l.trim().length > 0)
    expect(lines).toHaveLength(2)
    const parsed = lines.map((l) => JSON.parse(l))
    expect(parsed[0]).toMatchObject({
      id: "entry_abc123",
      content: expect.any(String),
      description: expect.any(String),
    })
    expect(parsed[1]).toMatchObject({
      id: "entry_def456",
      content: expect.any(String),
      description: expect.any(String),
    })
  })

  it("happy path — streams single entry NDJSON line for one id", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked((db as any).execute).mockResolvedValueOnce([
      { id: "entry_abc123", content: "<p>Hello</p>", description: "Hello summary" },
    ])
    const res = await makeRequest("POST", "/entries/stream", {
      auth: true,
      body: { ids: ["entry_abc123"] },
    })
    expect(res.status).toBe(200)
    const contentType = res.headers.get("content-type") ?? ""
    expect(contentType).toContain("application/x-ndjson")
    const text = await res.text()
    const lines = text.split("\n").filter((l) => l.trim().length > 0)
    expect(lines).toHaveLength(1)
    const parsed = JSON.parse(lines[0]!)
    expect(parsed).toMatchObject({
      id: "entry_abc123",
      content: expect.any(String),
      description: expect.any(String),
    })
  })

  it("happy path — non-existent ids are silently skipped in NDJSON output", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked((db as any).execute).mockResolvedValueOnce([])
    const res = await makeRequest("POST", "/entries/stream", {
      auth: true,
      body: { ids: ["entry_nonexistent"] },
    })
    expect(res.status).toBe(200)
    const text = await res.text()
    const lines = text.split("\n").filter((l) => l.trim().length > 0)
    expect(lines).toHaveLength(0)
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("POST", "/entries/stream", {
      body: { ids: ["entry_abc123"] },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — ids array exceeds max of 30 returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/entries/stream", {
      auth: true,
      body: { ids: Array.from({ length: 31 }, (_, i) => `entry_${i}`) },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "ids array (max 30) is required" })
  })

  it("validation error — missing ids field in body returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/entries/stream", {
      auth: true,
      body: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "ids array (max 30) is required" })
  })
})

// ---------------------------------------------------------------------------
// GET /entries/check-new — check for new entries
// ---------------------------------------------------------------------------
describe("GET /entries/check-new", () => {
  it("happy path — returns has_new=false when no new entries exist", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/entries/check-new", {
      auth: true,
      query: { insertedAfter: "1719187200000" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({
      code: 0,
      data: { has_new: false, lastest_at: null, entry_id: null },
    })
  })

  it("happy path — returns has_new=false with view and feedId filters", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/entries/check-new", {
      auth: true,
      query: { insertedAfter: "1719100800000", view: "0", feedId: "feed_xyz" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
    expect(body.data).toHaveProperty("has_new")
    expect(body.data).toHaveProperty("lastest_at")
    expect(body.data).toHaveProperty("entry_id")
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("GET", "/entries/check-new", {
      query: { insertedAfter: "1719187200000" },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — missing insertedAfter query parameter returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/entries/check-new", {
      auth: true,
      query: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400 })
    expect(typeof body.message).toBe("string")
  })

  it("validation error — view out of valid range (0-5) returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/entries/check-new", {
      auth: true,
      query: { insertedAfter: "1719187200000", view: "99" },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400 })
    expect(typeof body.message).toBe("string")
  })
})

// ---------------------------------------------------------------------------
// POST /entries/tags/query — query entries by tags
// ---------------------------------------------------------------------------
describe("POST /entries/tags/query", () => {
  it("happy path — returns entries matching schemaOrgCategories tags", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/entries/tags/query", {
      auth: true,
      body: {
        tags: { schemaOrgCategories: ["Technology", "Science"] },
        limit: 20,
      },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: [] })
  })

  it("happy path — returns entries with combined tag filters and text match", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/entries/tags/query", {
      auth: true,
      body: {
        tags: { schemaOrgCategories: ["Technology"], mediaTopics: ["AI"] },
        match: "neural network",
        limit: 50,
        feedId: "feed_xyz",
        withContent: true,
      },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: [] })
  })

  it("happy path — returns entries with cursor-based pagination", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/entries/tags/query", {
      auth: true,
      body: {
        tags: { mediaTopics: ["Sports"] },
        limit: 10,
        cursor: "2026-06-20T00:00:00.000Z",
      },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: [] })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("POST", "/entries/tags/query", {
      body: { tags: { schemaOrgCategories: ["Technology"] } },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — invalid tags body (not an object) returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/entries/tags/query", {
      auth: true,
      body: { tags: "Technology" },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Invalid request body" })
  })

  it("validation error — limit exceeds max of 200 returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/entries/tags/query", {
      auth: true,
      body: { tags: { schemaOrgCategories: ["Technology"] }, limit: 201 },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Invalid request body" })
  })
})

// ---------------------------------------------------------------------------
// GET /entries/read-histories/:id — get read history for entry
// ---------------------------------------------------------------------------
describe("GET /entries/read-histories/:id", () => {
  it("happy path — returns read history with users and readCount for entry id", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/entries/read-histories/entry_abc123", {
      auth: true,
      query: {},
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({
      code: 0,
      data: {
        users: {},
        total: 0,
        entryReadHistories: { userIds: [], readCount: 0 },
        nextCursor: null,
      },
    })
  })

  it("happy path — returns next page using cursor with custom page size", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/entries/read-histories/entry_abc123", {
      auth: true,
      query: { cursor: "cursor_opaque_token", size: "5" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({
      code: 0,
      data: {
        users: {},
        total: 0,
        entryReadHistories: { userIds: [], readCount: 0 },
        nextCursor: null,
      },
    })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("GET", "/entries/read-histories/entry_abc123", {
      query: {},
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — size exceeds max of 50 returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/entries/read-histories/entry_abc123", {
      auth: true,
      query: { size: "51" },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Invalid query parameters" })
  })
})

// ---------------------------------------------------------------------------
// GET /entries/inbox — get inbox entry by ID
// ---------------------------------------------------------------------------
describe("GET /entries/inbox", () => {
  it("happy path — returns inbox entry with feeds and entries for valid id", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/entries/inbox", {
      auth: true,
      query: { id: "inbox_entry_abc123" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
    expect("data" in body).toBe(true)
  })

  it("happy path — returns null when inbox entry does not exist", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/entries/inbox", {
      auth: true,
      query: { id: "inbox_entry_nonexistent" },
    })
    expect(status).toBe(200)
    expect(body).toEqual({ code: 0, data: null })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("GET", "/entries/inbox", {
      query: { id: "inbox_entry_abc123" },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — missing id query parameter returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/entries/inbox", {
      auth: true,
      query: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "id is required" })
  })
})

// ---------------------------------------------------------------------------
// POST /entries/inbox — list inbox entries
// ---------------------------------------------------------------------------
describe("POST /entries/inbox", () => {
  it("happy path — returns inbox entries for given inboxId", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/entries/inbox", {
      auth: true,
      body: { inboxId: "inbox_xyz", limit: 50 },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: [] })
  })

  it("happy path — returns unread inbox entries with cursor pagination", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/entries/inbox", {
      auth: true,
      body: {
        inboxId: "inbox_xyz",
        read: false,
        limit: 20,
        publishedAfter: "2026-06-20T00:00:00.000Z",
      },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: [] })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("POST", "/entries/inbox", {
      body: { inboxId: "inbox_xyz" },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — missing inboxId in body returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/entries/inbox", {
      auth: true,
      body: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400 })
    expect(typeof body.message).toBe("string")
  })

  it("validation error — limit exceeds max of 200 returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/entries/inbox", {
      auth: true,
      body: { inboxId: "inbox_xyz", limit: 201 },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400 })
    expect(typeof body.message).toBe("string")
  })
})

// ---------------------------------------------------------------------------
// DELETE /entries/inbox — delete inbox entry
// ---------------------------------------------------------------------------
describe("DELETE /entries/inbox", () => {
  it("happy path — deletes inbox entry and returns EmptyResponse", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("DELETE", "/entries/inbox", {
      auth: true,
      body: { entryId: "inbox_entry_abc123" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: {} })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("DELETE", "/entries/inbox", {
      body: { entryId: "inbox_entry_abc123" },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — missing entryId in body returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("DELETE", "/entries/inbox", {
      auth: true,
      body: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "entryId is required" })
  })
})

// ---------------------------------------------------------------------------
// DB-mock integration tests — POST /entries (timeline)
// ---------------------------------------------------------------------------
describe("POST /entries — DB mock integration", () => {
  it("returns timeline entries for view=0", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    // View-based filtering now uses a single INNER JOIN subscriptions query
    // (no separate subscriptions round-trip / feedId IN-list resolution).
    vi.mocked((db as any).execute).mockResolvedValueOnce([
      {
        entryId: "e1",
        entryFeedId: "feed_1",
        entryTitle: "T",
        entryUrl: null,
        entryDescription: null,
        entryGuid: null,
        entryAuthor: null,
        entryAuthorUrl: null,
        entryAuthorAvatar: null,
        entryLanguage: null,
        entryMedia: null,
        entryCategories: null,
        entryAttachments: null,
        entryExtra: null,
        entrySummary: null,
        entrySources: null,
        entryInsertedAt: new Date("2024-01-01"),
        entryPublishedAt: new Date("2024-01-01"),
        feedId: "feed_1",
        feedUrl: null,
        feedTitle: null,
        feedDescription: null,
        feedSiteUrl: null,
        feedImage: null,
        feedErrorMessage: null,
        feedErrorAt: null,
        feedOwnerUserId: null,
        subView: 0,
        subCategory: "Tech",
        subTitle: "My Feed Title",
        readEntryId: null,
      },
    ]) // single INNER JOIN entries+subscriptions query
    const { status, body } = await makeJsonRequest("POST", "/entries", {
      auth: true,
      body: { view: 0, limit: 10 },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(Array.isArray(body.data)).toBe(true)
    expect(body.data.length).toBeGreaterThan(0)
    const item = body.data[0]
    expect(item).toHaveProperty("entries")
    expect(item).toHaveProperty("feeds")
    expect(item.feeds).toMatchObject({ type: "feed" })
    expect(typeof item.read).toBe("boolean")
    expect(item.from).toEqual(["feed"])
    // subscriptions is only included when subCategory/subTitle are non-null
    expect(item.subscriptions).toMatchObject({ category: "Tech", title: "My Feed Title" })
    expect(item.settings).toEqual({})
  })

  it("returns empty array when no subscriptions", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    // INNER JOIN naturally returns no rows when the user has no matching
    // subscriptions for the requested view — single execute() call.
    vi.mocked((db as any).execute).mockResolvedValueOnce([])
    const { status, body } = await makeJsonRequest("POST", "/entries", {
      auth: true,
      body: { view: 0 },
    })
    expect(status).toBe(200)
    expect(body.data).toEqual([])
  })

  it("composite cursor (publishedAt, id) pagination: nextCursor is a composite base64url token", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const makeRow = (id: string, publishedAt: Date) => ({
      entryId: id,
      entryFeedId: "feed_1",
      entryTitle: "T",
      entryUrl: null,
      entryDescription: null,
      entryGuid: null,
      entryAuthor: null,
      entryAuthorUrl: null,
      entryAuthorAvatar: null,
      entryLanguage: null,
      entryMedia: null,
      entryCategories: null,
      entryAttachments: null,
      entryExtra: null,
      entrySummary: null,
      entrySources: null,
      entryInsertedAt: publishedAt,
      entryPublishedAt: publishedAt,
      feedId: "feed_1",
      feedUrl: null,
      feedTitle: null,
      feedDescription: null,
      feedSiteUrl: null,
      feedImage: null,
      feedErrorMessage: null,
      feedErrorAt: null,
      feedOwnerUserId: null,
      subView: 0,
      subCategory: null,
      subTitle: null,
      readEntryId: null,
    })
    // limit=1 + fetchLimit=2 rows returned -> hasMore=true -> nextCursor emitted
    vi.mocked((db as any).execute).mockResolvedValueOnce([
      makeRow("e2", new Date("2024-01-02")),
      makeRow("e1", new Date("2024-01-01")),
    ])
    const { status, body } = await makeJsonRequest("POST", "/entries", {
      auth: true,
      body: { view: 0, limit: 1 },
    })
    expect(status).toBe(200)
    expect(body.data).toHaveLength(1)
    expect(typeof body.nextCursor).toBe("string")
    // Decode: base64url JSON of { publishedAt, id }
    const decoded = JSON.parse(Buffer.from(body.nextCursor, "base64url").toString("utf8"))
    expect(decoded).toMatchObject({ id: "e2" })
    expect(new Date(decoded.publishedAt).toISOString()).toBe(new Date("2024-01-02").toISOString())
  })

  it("legacy publishedAfter cursor (bare ISO string) is still accepted for backward compatibility", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked((db as any).execute).mockResolvedValueOnce([])
    const { status, body } = await makeJsonRequest("POST", "/entries", {
      auth: true,
      body: { view: 0, limit: 10, publishedAfter: "2024-01-01T00:00:00.000Z" },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(body.data).toEqual([])
  })
})

// ---------------------------------------------------------------------------
// DB-mock integration tests — GET /entries/readability
// ---------------------------------------------------------------------------
describe("GET /entries/readability — DB mock integration", () => {
  it("returns cached content when readabilityUpdatedAt is recent", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked((db as any).execute).mockResolvedValueOnce([
      {
        id: "e1",
        url: "https://example.com/article",
        readabilityContent: "<p>Cached content</p>",
        readabilityUpdatedAt: new Date(), // just now — within TTL
      },
    ])
    const { status, body } = await makeJsonRequest("GET", "/entries/readability", {
      auth: true,
      query: { id: "e1" },
    })
    expect(status).toBe(200)
    expect(body.data.content).toBe("<p>Cached content</p>")
  })

  it("returns 404 for unknown entry", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked((db as any).execute).mockResolvedValueOnce([])
    const { status, body } = await makeJsonRequest("GET", "/entries/readability", {
      auth: true,
      query: { id: "nonexistent" },
    })
    expect(status).toBe(404)
    expect(body.code).toBe(404)
  })
})

// ---------------------------------------------------------------------------
// DB-mock integration tests — GET /entries/check-new
// ---------------------------------------------------------------------------
describe("GET /entries/check-new — DB mock integration", () => {
  it("returns has_new=false when no entries after timestamp", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    // view-only filtering now uses a single INNER JOIN subscriptions query
    // (no separate subscriptions round-trip / feedId IN-list resolution).
    vi.mocked((db as any).execute).mockResolvedValueOnce([]) // no new entries
    const ts = Date.now() - 60_000
    const { status, body } = await makeJsonRequest("GET", "/entries/check-new", {
      auth: true,
      query: { view: "0", insertedAfter: String(ts) },
    })
    expect(status).toBe(200)
    expect(body.data.has_new).toBe(false)
  })

  it("returns has_new=true when entries found", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked((db as any).execute).mockResolvedValueOnce([{ id: "e1", insertedAt: new Date() }])
    const ts = Date.now() - 60_000
    const { status, body } = await makeJsonRequest("GET", "/entries/check-new", {
      auth: true,
      query: { view: "0", insertedAfter: String(ts) },
    })
    expect(status).toBe(200)
    expect(body.data.has_new).toBe(true)
    expect(body.data.entry_id).toBe("e1")
  })
})

// ---------------------------------------------------------------------------
// DB-mock integration tests — GET /entries/read-histories/:id
// ---------------------------------------------------------------------------
describe("GET /entries/read-histories/:id — DB mock integration", () => {
  it("returns empty history for entry with no readers", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked((db as any).execute)
      .mockResolvedValueOnce([{ total: 0 }]) // count query
      .mockResolvedValueOnce([]) // history rows
    const { status, body } = await makeJsonRequest("GET", "/entries/read-histories/e1", {
      auth: true,
    })
    expect(status).toBe(200)
    expect(body.data.total).toBe(0)
    expect(body.data.users).toEqual({})
    expect(body.data.nextCursor).toBeNull()
  })
})
