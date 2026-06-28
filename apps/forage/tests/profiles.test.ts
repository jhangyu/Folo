import { beforeEach, describe, expect, it, vi } from "vitest"

import { auth } from "../src/auth"
import { db } from "../src/db"
import { makeJsonRequest, TEST_SESSION } from "./helpers"

beforeEach(() => {
  vi.mocked(auth.api.getSession).mockResolvedValue(null)
})

// ---------------------------------------------------------------------------
// GET /profiles/:id
// ---------------------------------------------------------------------------
describe("GET /profiles", () => {
  it("happy path — returns profile for valid user id", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked((db as any).execute).mockResolvedValueOnce([
      {
        id: "user_abc123",
        name: null,
        handle: null,
        image: null,
        bio: null,
        website: null,
        socialLinks: null,
        createdAt: "2026-06-24T00:00:00.000Z",
        updatedAt: "2026-06-24T00:00:00.000Z",
      },
    ])
    const { status, body } = await makeJsonRequest("GET", "/profiles", {
      auth: true,
      query: { id: "user_abc123" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({
      code: 0,
      data: {
        id: "user_abc123",
        name: null,
        handle: null,
        image: null,
        bio: null,
        website: null,
        socialLinks: null,
      },
    })
    expect(body.data.createdAt).toBeDefined()
    expect(body.data.updatedAt).toBeDefined()
  })

  it("happy path — returns profile queried by handle", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked((db as any).execute).mockResolvedValueOnce([
      {
        id: "user_abc123",
        name: null,
        handle: "john_doe",
        image: null,
        bio: null,
        website: null,
        socialLinks: null,
        createdAt: "2026-06-24T00:00:00.000Z",
        updatedAt: "2026-06-24T00:00:00.000Z",
      },
    ])
    const { status, body } = await makeJsonRequest("GET", "/profiles", {
      auth: true,
      query: { handle: "john_doe" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({
      code: 0,
      data: {
        id: "user_abc123",
        name: null,
        handle: "john_doe",
        image: null,
        bio: null,
        website: null,
        socialLinks: null,
      },
    })
    expect(body.data.createdAt).toBeDefined()
    expect(body.data.updatedAt).toBeDefined()
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("GET", "/profiles", {
      query: { id: "user_abc123" },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("not found — profile does not exist returns 404", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked((db as any).execute).mockResolvedValueOnce([])
    const { status, body } = await makeJsonRequest("GET", "/profiles", {
      auth: true,
      query: { id: "nonexistent_user" },
    })
    expect(status).toBe(404)
    expect(body).toMatchObject({ code: 404, message: "Profile not found" })
  })
})

// ---------------------------------------------------------------------------
// POST /profiles/batch
// ---------------------------------------------------------------------------
describe("POST /profiles/batch", () => {
  it("happy path — returns profiles map for given ids", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked((db as any).execute).mockResolvedValueOnce([
      {
        id: "user_abc123",
        name: null,
        handle: null,
        image: null,
        bio: null,
        website: null,
        socialLinks: null,
        createdAt: "2026-06-24T00:00:00.000Z",
        updatedAt: "2026-06-24T00:00:00.000Z",
      },
      {
        id: "user_def456",
        name: null,
        handle: null,
        image: null,
        bio: null,
        website: null,
        socialLinks: null,
        createdAt: "2026-06-24T00:00:00.000Z",
        updatedAt: "2026-06-24T00:00:00.000Z",
      },
    ])
    const { status, body } = await makeJsonRequest("POST", "/profiles/batch", {
      auth: true,
      body: { ids: ["user_abc123", "user_def456"] },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
    expect(body.data).toHaveProperty("user_abc123")
    expect(body.data).toHaveProperty("user_def456")
    expect(body.data.user_abc123).toMatchObject({ id: "user_abc123" })
    expect(body.data.user_def456).toMatchObject({ id: "user_def456" })
    expect(body.data.user_abc123.createdAt).toBeDefined()
    expect(body.data.user_abc123.updatedAt).toBeDefined()
  })

  it("happy path — returns map with single id", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked((db as any).execute).mockResolvedValueOnce([
      {
        id: "user_abc123",
        name: null,
        handle: null,
        image: null,
        bio: null,
        website: null,
        socialLinks: null,
        createdAt: "2026-06-24T00:00:00.000Z",
        updatedAt: "2026-06-24T00:00:00.000Z",
      },
    ])
    const { status, body } = await makeJsonRequest("POST", "/profiles/batch", {
      auth: true,
      body: { ids: ["user_abc123"] },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
    expect(body.data).toHaveProperty("user_abc123")
    expect(body.data.user_abc123).toMatchObject({ id: "user_abc123" })
    expect(body.data.user_abc123.createdAt).toBeDefined()
    expect(body.data.user_abc123.updatedAt).toBeDefined()
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("POST", "/profiles/batch", {
      body: { ids: ["user_abc123"] },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — missing ids field returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/profiles/batch", {
      auth: true,
      body: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Invalid request body" })
  })

  it("validation error — empty ids array returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/profiles/batch", {
      auth: true,
      body: { ids: [] },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Invalid request body" })
  })

  it("validation error — ids array exceeds max of 100 returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/profiles/batch", {
      auth: true,
      body: { ids: Array.from({ length: 101 }, (_, i) => `user_${i}`) },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Invalid request body" })
  })
})
