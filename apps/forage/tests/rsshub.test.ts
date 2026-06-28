import { beforeEach, describe, expect, it, vi } from "vitest"

import { auth } from "../src/auth"
import { db } from "../src/db"
import { makeJsonRequest, TEST_SESSION } from "./helpers"

// The db mock is a self-referencing chain: every method returns `this`,
// with `execute` and `returning` as terminal resolvers (default: []).
// Cast to access the mock fns that setup.ts adds at runtime.
const dbAny = db as any

beforeEach(() => {
  vi.mocked(auth.api.getSession).mockResolvedValue(null)
  // Reset terminal resolvers to empty defaults
  dbAny.execute.mockResolvedValue([])
  dbAny.returning.mockResolvedValue([])
})

// ---------------------------------------------------------------------------
// GET /rsshub/list
// ---------------------------------------------------------------------------
describe("GET /rsshub/list", () => {
  it("happy path — returns array of instances with owner info", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    dbAny.execute.mockResolvedValueOnce([
      {
        id: "rsshub_instance_01",
        ownerUserId: "test-user-id",
        price: 0,
        userLimit: null,
        description: null,
        errorMessage: null,
        errorAt: null,
        userCount: 1,
        ownerId: "test-user-id",
        ownerHandle: null,
        ownerName: "Test User",
        ownerImage: null,
      },
    ])

    const { status, body } = await makeJsonRequest("GET", "/rsshub/list", { auth: true })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
    expect(Array.isArray(body.data)).toBe(true)
    expect(body.data.length).toBe(1)
    expect(body.data[0]).toMatchObject({
      id: "rsshub_instance_01",
      ownerUserId: "test-user-id",
      owner: { id: "test-user-id", name: "Test User" },
    })
  })

  it("happy path — returns empty array when no instances registered", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    // Default execute mock returns []

    const { status, body } = await makeJsonRequest("GET", "/rsshub/list", { auth: true })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: [] })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("GET", "/rsshub/list")
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })
})

// ---------------------------------------------------------------------------
// GET /rsshub (by query param id)
// ---------------------------------------------------------------------------
describe("GET /rsshub/:id", () => {
  it("happy path — returns instance with baseUrl and accessKey for valid id", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    dbAny.execute.mockResolvedValueOnce([
      {
        id: "rsshub_instance_01",
        baseUrl: "https://rsshub.app",
        accessKey: null,
        ownerUserId: "test-user-id",
        price: 0,
        description: null,
        userLimit: null,
        errorMessage: null,
        errorAt: null,
      },
    ])

    const { status, body } = await makeJsonRequest("GET", "/rsshub", {
      auth: true,
      query: { id: "rsshub_instance_01" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
    expect(body.data).toHaveProperty("instance")
    expect(body.data.instance).toMatchObject({
      id: "rsshub_instance_01",
      baseUrl: "https://rsshub.app",
    })
    expect(body.data).toHaveProperty("purchase", null)
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("GET", "/rsshub", {
      query: { id: "rsshub_instance_01" },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("not found — non-existent instance id returns 404", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    // Default execute returns [] → not found

    const { status, body } = await makeJsonRequest("GET", "/rsshub", {
      auth: true,
      query: { id: "rsshub_nonexistent" },
    })
    expect(status).toBe(404)
    expect(body).toMatchObject({ code: 404, message: "Instance not found" })
  })
})

// ---------------------------------------------------------------------------
// POST /rsshub
// ---------------------------------------------------------------------------
describe("POST /rsshub", () => {
  it("happy path — creates instance with baseUrl only", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/rsshub", {
      auth: true,
      body: { baseUrl: "https://rsshub.app" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: null })
  })

  it("happy path — creates instance with baseUrl and accessKey", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/rsshub", {
      auth: true,
      body: {
        baseUrl: "https://self-hosted.rsshub.example.com",
        accessKey: "my_secret_key",
      },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: null })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("POST", "/rsshub", {
      body: { baseUrl: "https://rsshub.app" },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — missing required baseUrl returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/rsshub", {
      auth: true,
      body: { accessKey: "my_secret_key" },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "baseUrl is required" })
  })

  it("validation error — invalid baseUrl format returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/rsshub", {
      auth: true,
      body: { baseUrl: "not-a-valid-url" },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Invalid request body" })
  })
})

// ---------------------------------------------------------------------------
// POST /rsshub/use
// ---------------------------------------------------------------------------
describe("POST /rsshub/use", () => {
  it("happy path — sets specified instance as active", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    // First execute: instance lookup returns a row
    dbAny.execute.mockResolvedValueOnce([{ id: "rsshub_instance_01" }])
    // Subsequent executes (delete, insert) use default []

    const { status, body } = await makeJsonRequest("POST", "/rsshub/use", {
      auth: true,
      body: { id: "rsshub_instance_01" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: null })
  })

  it("happy path — passing null id resets to default public instance", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)

    const { status, body } = await makeJsonRequest("POST", "/rsshub/use", {
      auth: true,
      body: { id: null },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: null })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("POST", "/rsshub/use", {
      body: { id: "rsshub_instance_01" },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — missing id field returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/rsshub/use", {
      auth: true,
      body: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Invalid request body" })
  })

  it("not found — non-existent instance id returns 404", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    // Default execute returns [] → instance not found

    const { status, body } = await makeJsonRequest("POST", "/rsshub/use", {
      auth: true,
      body: { id: "rsshub_nonexistent" },
    })
    expect(status).toBe(404)
    expect(body).toMatchObject({ code: 404, message: "Instance not found" })
  })
})

// ---------------------------------------------------------------------------
// DELETE /rsshub
// ---------------------------------------------------------------------------
describe("DELETE /rsshub", () => {
  it("happy path — successfully deletes existing instance", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    // returning mock indicates a row was deleted
    dbAny.returning.mockResolvedValueOnce([{ id: "rsshub_instance_01" }])

    const { status, body } = await makeJsonRequest("DELETE", "/rsshub", {
      auth: true,
      body: { id: "rsshub_instance_01" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: null })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("DELETE", "/rsshub", {
      body: { id: "rsshub_instance_01" },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("not found — deleting a non-existent instance returns 404", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    // returning mock returns [] → no rows deleted

    const { status, body } = await makeJsonRequest("DELETE", "/rsshub", {
      auth: true,
      body: { id: "rsshub_nonexistent" },
    })
    expect(status).toBe(404)
    expect(body).toMatchObject({ code: 404, message: "Instance not found" })
  })
})

// ---------------------------------------------------------------------------
// GET /rsshub/status
// ---------------------------------------------------------------------------
describe("GET /rsshub/status", () => {
  it("happy path — returns connected status for a reachable instance", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    dbAny.execute.mockResolvedValueOnce([
      {
        id: "usage_01",
        rsshubId: "rsshub_instance_01",
        userId: "test-user-id",
      },
    ])

    const { status, body } = await makeJsonRequest("GET", "/rsshub/status", { auth: true })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
    expect(body.data).toHaveProperty("purchase", null)
    expect(body.data).toHaveProperty("usage")
  })

  it("happy path — returns disconnected status when instance is unreachable", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    // Default execute returns [] → no usage

    const { status, body } = await makeJsonRequest("GET", "/rsshub/status", { auth: true })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
    expect(body.data).toHaveProperty("purchase", null)
    expect(body.data.usage).toBeUndefined()
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("GET", "/rsshub/status")
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })
})
