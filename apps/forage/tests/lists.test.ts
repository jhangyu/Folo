import { beforeEach, describe, expect, it, vi } from "vitest"

import { auth } from "../src/auth"
import { db } from "../src/db"
import { makeJsonRequest, TEST_SESSION } from "./helpers"

beforeEach(() => {
  vi.mocked(auth.api.getSession).mockResolvedValue(null)
})

describe("GET /lists/:id", () => {
  it("happy path — returns list data for a valid list ID", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked((db as any).execute).mockResolvedValueOnce([
      { id: "list_abc123", title: "Test List", feedIds: [], ownerUserId: "test-user-id" },
    ])
    const { status, body } = await makeJsonRequest("GET", "/lists/list_abc123", { auth: true })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
    expect(body).toHaveProperty("data")
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status } = await makeJsonRequest("GET", "/lists/list_abc123")
    expect(status).toBe(401)
  })

  it.todo("not found — non-existent list ID returns 404")
})

describe("GET /lists/list", () => {
  it("happy path — returns all lists for the authenticated user", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/lists/list", { auth: true })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
    expect(Array.isArray(body.data)).toBe(true)
  })

  it("happy path — returns lists for a specified userId", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/lists/list", {
      auth: true,
      query: { userId: "user_other123" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
    expect(Array.isArray(body.data)).toBe(true)
  })

  it("happy path — returns empty array when user has no lists", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/lists/list", { auth: true })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: [] })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status } = await makeJsonRequest("GET", "/lists/list")
    expect(status).toBe(401)
  })
})

describe("POST /lists", () => {
  it("happy path — creates list with required fields and returns created data", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/lists", {
      auth: true,
      body: { title: "My New List", view: 0, fee: 0 },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
  })

  it("happy path — creates list with all optional fields", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/lists", {
      auth: true,
      body: {
        title: "Premium List",
        description: "A premium curated list",
        image: "https://example.com/image.png",
        view: 1,
        fee: 500,
      },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status } = await makeJsonRequest("POST", "/lists", {
      body: { title: "My New List", view: 0, fee: 0 },
    })
    expect(status).toBe(401)
  })

  it("validation error — missing title returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/lists", {
      auth: true,
      body: { view: 0, fee: 0 },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "title, view and fee are required" })
  })

  it("validation error — missing fee returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/lists", {
      auth: true,
      body: { title: "My New List", view: 0 },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "title, view and fee are required" })
  })

  it("validation error — view out of range (>5) returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/lists", {
      auth: true,
      body: { title: "My New List", view: 99, fee: 0 },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "title, view and fee are required" })
  })
})

describe("PATCH /lists", () => {
  it("happy path — updates list title for a valid listId", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked((db as any).returning).mockResolvedValueOnce([{ id: "list_abc123" }])
    const { status, body } = await makeJsonRequest("PATCH", "/lists", {
      auth: true,
      body: { listId: "list_abc123", title: "Updated Title" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: null })
  })

  it("happy path — updates multiple fields at once", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked((db as any).returning).mockResolvedValueOnce([{ id: "list_abc123" }])
    const { status, body } = await makeJsonRequest("PATCH", "/lists", {
      auth: true,
      body: {
        listId: "list_abc123",
        title: "Updated Title",
        description: "New description",
        fee: 100,
      },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: null })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status } = await makeJsonRequest("PATCH", "/lists", {
      body: { listId: "list_abc123", title: "Updated Title" },
    })
    expect(status).toBe(401)
  })

  it("validation error — missing listId returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("PATCH", "/lists", {
      auth: true,
      body: { title: "Updated Title" },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "listId is required" })
  })

  it("validation error — empty body returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("PATCH", "/lists", {
      auth: true,
      body: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "listId is required" })
  })
})

describe("DELETE /lists", () => {
  it("happy path — deletes list for a valid listId", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked((db as any).returning).mockResolvedValueOnce([{ id: "list_abc123" }])
    const { status, body } = await makeJsonRequest("DELETE", "/lists", {
      auth: true,
      body: { listId: "list_abc123" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: null })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status } = await makeJsonRequest("DELETE", "/lists", {
      body: { listId: "list_abc123" },
    })
    expect(status).toBe(401)
  })

  it("validation error — missing listId returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("DELETE", "/lists", {
      auth: true,
      body: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "listId is required" })
  })
})

describe("POST /lists/feeds", () => {
  it("happy path — adds a single feed to a list via feedId", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked((db as any).execute).mockResolvedValueOnce([{ feedIds: [] }])
    const { status, body } = await makeJsonRequest("POST", "/lists/feeds", {
      auth: true,
      body: { listId: "list_abc123", feedId: "feed_xyz789" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
    expect(Array.isArray(body.data)).toBe(true)
  })

  it("happy path — adds multiple feeds to a list via feedIds array", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked((db as any).execute).mockResolvedValueOnce([{ feedIds: [] }])
    const { status, body } = await makeJsonRequest("POST", "/lists/feeds", {
      auth: true,
      body: { listId: "list_abc123", feedIds: ["feed_xyz789", "feed_uvw456"] },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
    expect(Array.isArray(body.data)).toBe(true)
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status } = await makeJsonRequest("POST", "/lists/feeds", {
      body: { listId: "list_abc123", feedId: "feed_xyz789" },
    })
    expect(status).toBe(401)
  })

  it("validation error — missing listId returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/lists/feeds", {
      auth: true,
      body: { feedId: "feed_xyz789" },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "listId is required" })
  })

  it("validation error — empty body returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/lists/feeds", {
      auth: true,
      body: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "listId is required" })
  })
})

describe("DELETE /lists/feeds", () => {
  it("happy path — removes feed from list for valid listId and feedId", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked((db as any).execute).mockResolvedValueOnce([{ feedIds: ["feed_xyz789"] }])
    const { status, body } = await makeJsonRequest("DELETE", "/lists/feeds", {
      auth: true,
      body: { listId: "list_abc123", feedId: "feed_xyz789" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: null })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status } = await makeJsonRequest("DELETE", "/lists/feeds", {
      body: { listId: "list_abc123", feedId: "feed_xyz789" },
    })
    expect(status).toBe(401)
  })

  it("validation error — missing feedId returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("DELETE", "/lists/feeds", {
      auth: true,
      body: { listId: "list_abc123" },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "listId and feedId are required" })
  })

  it("validation error — missing listId returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("DELETE", "/lists/feeds", {
      auth: true,
      body: { feedId: "feed_xyz789" },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "listId and feedId are required" })
  })
})
