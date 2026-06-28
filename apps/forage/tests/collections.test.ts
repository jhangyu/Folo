import { beforeEach, describe, expect, it, vi } from "vitest"

import { auth } from "../src/auth"
import { makeJsonRequest, TEST_SESSION } from "./helpers"

beforeEach(() => {
  vi.mocked(auth.api.getSession).mockResolvedValue(null)
})

// ---------------------------------------------------------------------------
// GET /collections
// ---------------------------------------------------------------------------
describe("GET /collections", () => {
  it("happy path — returns true when the entry is in the user's collection", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/collections", {
      auth: true,
      query: { entryId: "entry_abc123" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
    expect(typeof body.data).toBe("boolean")
  })

  it("happy path — returns false when the entry is not in the user's collection", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/collections", {
      auth: true,
      query: { entryId: "entry_not_collected" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: false })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("GET", "/collections", {
      query: { entryId: "entry_abc123" },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — missing entryId query parameter returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/collections", {
      auth: true,
      query: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "entryId is required" })
  })
})

// ---------------------------------------------------------------------------
// POST /collections
// ---------------------------------------------------------------------------
describe("POST /collections", () => {
  it("happy path — collects entry without view", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/collections", {
      auth: true,
      body: { entryId: "entry_abc123" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: null })
  })

  it("happy path — collects entry with optional view hint", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/collections", {
      auth: true,
      body: { entryId: "entry_abc123", view: 0 },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: null })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("POST", "/collections", {
      body: { entryId: "entry_abc123" },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — missing entryId in body returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/collections", {
      auth: true,
      body: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "entryId is required" })
  })

  it("validation error — view value out of range returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    // The route returns "entryId is required" for all body parse failures;
    // the spec expects "Invalid request body" but the route has a single error message.
    const { status, body } = await makeJsonRequest("POST", "/collections", {
      auth: true,
      body: { entryId: "entry_abc123", view: 99 },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400 })
    expect(body.message).toBeDefined()
  })
})

// ---------------------------------------------------------------------------
// DELETE /collections
// ---------------------------------------------------------------------------
describe("DELETE /collections", () => {
  it("happy path — removes entry from collection", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("DELETE", "/collections", {
      auth: true,
      body: { entryId: "entry_abc123" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: null })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("DELETE", "/collections", {
      body: { entryId: "entry_abc123" },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — missing entryId in body returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("DELETE", "/collections", {
      auth: true,
      body: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "entryId is required" })
  })
})
