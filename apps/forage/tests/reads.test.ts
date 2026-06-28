import { beforeEach, describe, expect, it, vi } from "vitest"

import { auth } from "../src/auth"
import { makeJsonRequest, TEST_SESSION } from "./helpers"

beforeEach(() => {
  vi.mocked(auth.api.getSession).mockResolvedValue(null)
})

// ---------------------------------------------------------------------------
// GET /reads
// ---------------------------------------------------------------------------
describe("GET /reads", () => {
  it("happy path — returns unread count map filtered by view", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/reads", {
      auth: true,
      query: { view: "0" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
    expect(body.data).toBeDefined()
  })

  it("happy path — returns unread count map for all views when view is omitted", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/reads", {
      auth: true,
      query: {},
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
    expect(body.data).toBeDefined()
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("GET", "/reads", {
      query: { view: "0" },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — view value out of range returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/reads", {
      auth: true,
      query: { view: "99" },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Invalid query parameters" })
  })
})

// ---------------------------------------------------------------------------
// POST /reads
// ---------------------------------------------------------------------------
describe("POST /reads", () => {
  it("happy path — marks entries as read with entryIds array", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/reads", {
      auth: true,
      body: { entryIds: ["entry_aaa", "entry_bbb"] },
    })
    expect(status).toBe(200)
    expect(body).toEqual({ code: 0, data: null })
  })

  it("happy path — marks inbox entries as read with isInbox and readHistories", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/reads", {
      auth: true,
      body: {
        entryIds: ["entry_inbox_111"],
        isInbox: true,
        readHistories: ["entry_inbox_111"],
      },
    })
    expect(status).toBe(200)
    expect(body).toEqual({ code: 0, data: null })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("POST", "/reads", {
      body: { entryIds: ["entry_aaa"] },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("empty body — no entryIds returns 200 with code 0 (empty list is a no-op)", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/reads", {
      auth: true,
      body: {},
    })
    expect(status).toBe(200)
    expect(body).toEqual({ code: 0, data: null })
  })
})

// ---------------------------------------------------------------------------
// DELETE /reads
// ---------------------------------------------------------------------------
describe("DELETE /reads", () => {
  it("happy path — marks a feed entry as unread", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("DELETE", "/reads", {
      auth: true,
      body: { entryId: "entry_aaa" },
    })
    expect(status).toBe(200)
    expect(body).toEqual({ code: 0, data: null })
  })

  it("happy path — marks an inbox entry as unread with isInbox flag", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("DELETE", "/reads", {
      auth: true,
      body: { entryId: "entry_inbox_111", isInbox: true },
    })
    expect(status).toBe(200)
    expect(body).toEqual({ code: 0, data: null })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("DELETE", "/reads", {
      body: { entryId: "entry_aaa" },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — missing entryId in body returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("DELETE", "/reads", {
      auth: true,
      body: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "entryId is required" })
  })
})

// ---------------------------------------------------------------------------
// POST /reads/all
// ---------------------------------------------------------------------------
describe("POST /reads/all", () => {
  it("happy path — marks all entries as read with no filters", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/reads/all", {
      auth: true,
      body: {},
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: { read: {} } })
  })

  it("happy path — marks all entries in a specific view/feedId as read", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/reads/all", {
      auth: true,
      body: {
        view: 0,
        feedId: "feed_abc123",
        startTime: 1_700_000_000_000,
        endTime: 1_750_000_000_000,
        excludePrivate: true,
      },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: { read: {} } })
  })

  it("happy path — marks all entries for a list as read", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/reads/all", {
      auth: true,
      body: { listId: "list_xyz" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: { read: {} } })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("POST", "/reads/all", {
      body: { feedId: "feed_abc123" },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — view value out of range returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/reads/all", {
      auth: true,
      body: { view: 99 },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Invalid request body" })
  })
})

// ---------------------------------------------------------------------------
// GET /reads/total-count
// ---------------------------------------------------------------------------
describe("GET /reads/total-count", () => {
  it("happy path — returns total unread count", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/reads/total-count", {
      auth: true,
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
    expect(body.data).toHaveProperty("count")
    expect(typeof body.data.count).toBe("number")
  })

  it("happy path — returns zero when all entries are read", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/reads/total-count", {
      auth: true,
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: { count: 0 } })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("GET", "/reads/total-count")
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })
})
