import { beforeEach, describe, expect, it, vi } from "vitest"

import { auth } from "../src/auth"
import { db } from "../src/db"
import { makeJsonRequest, TEST_SESSION } from "./helpers"

beforeEach(() => {
  vi.mocked(auth.api.getSession).mockResolvedValue(null)
})

// Shared inbox row used across mock helpers
const MOCK_INBOX = {
  id: "inbox-1",
  handle: "test-inbox",
  secret: "s3cr3t",
  userId: "test-user-id",
  title: null,
  createdAt: new Date(),
  updatedAt: new Date(),
}

// ---------------------------------------------------------------------------
// GET /inboxes — get inbox by handle (auth required)
// ---------------------------------------------------------------------------

describe("GET /inboxes", () => {
  it("happy path — returns inbox data for valid handle", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked((db as any).execute).mockResolvedValueOnce([MOCK_INBOX])
    const { status, body } = await makeJsonRequest("GET", "/inboxes", {
      auth: true,
      query: { handle: "my-inbox" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("GET", "/inboxes", {
      query: { handle: "my-inbox" },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — missing handle query param returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/inboxes", {
      auth: true,
      query: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "handle is required" })
  })
})

// ---------------------------------------------------------------------------
// GET /inboxes/list — list all inboxes (auth required)
// ---------------------------------------------------------------------------

describe("GET /inboxes/list", () => {
  it("happy path — returns array of inboxes for current user", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/inboxes/list", {
      auth: true,
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
    expect(Array.isArray(body.data)).toBe(true)
  })

  it("happy path — returns empty array when user has no inboxes", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/inboxes/list", {
      auth: true,
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: [] })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("GET", "/inboxes/list")
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })
})

// ---------------------------------------------------------------------------
// POST /inboxes — create inbox (auth required)
// ---------------------------------------------------------------------------

describe("POST /inboxes", () => {
  it("happy path — creates inbox with handle and optional title", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked((db as any).returning).mockResolvedValueOnce([
      {
        id: "inbox-1",
        handle: "new-inbox",
        secret: "generated-secret",
        userId: "test-user-id",
        title: "New Inbox",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ])
    const { status, body } = await makeJsonRequest("POST", "/inboxes", {
      auth: true,
      body: { handle: "new-inbox", title: "New Inbox" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: {} })
  })

  it("happy path — creates inbox with handle only (title optional)", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked((db as any).returning).mockResolvedValueOnce([
      {
        id: "inbox-1",
        handle: "minimal-inbox",
        secret: "generated-secret",
        userId: "test-user-id",
        title: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ])
    const { status, body } = await makeJsonRequest("POST", "/inboxes", {
      auth: true,
      body: { handle: "minimal-inbox" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: {} })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("POST", "/inboxes", {
      body: { handle: "new-inbox" },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — missing handle in body returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/inboxes", {
      auth: true,
      body: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "handle is required" })
  })
})

// ---------------------------------------------------------------------------
// PUT /inboxes — update inbox (auth required)
// ---------------------------------------------------------------------------

describe("PUT /inboxes", () => {
  it("happy path — updates inbox title and returns EmptyResponse", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked((db as any).returning).mockResolvedValueOnce([
      {
        ...MOCK_INBOX,
        title: "Updated Title",
      },
    ])
    const { status, body } = await makeJsonRequest("PUT", "/inboxes", {
      auth: true,
      body: { handle: "my-inbox", title: "Updated Title" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: {} })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("PUT", "/inboxes", {
      body: { handle: "my-inbox", title: "Updated Title" },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — missing handle in body returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("PUT", "/inboxes", {
      auth: true,
      body: { title: "No Handle" },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "handle and title are required" })
  })

  it("validation error — missing title in body returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("PUT", "/inboxes", {
      auth: true,
      body: { handle: "my-inbox" },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "handle and title are required" })
  })
})

// ---------------------------------------------------------------------------
// DELETE /inboxes — delete inbox (auth required)
// ---------------------------------------------------------------------------

describe("DELETE /inboxes", () => {
  it("happy path — deletes inbox and returns EmptyResponse", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked((db as any).returning).mockResolvedValueOnce([MOCK_INBOX])
    const { status, body } = await makeJsonRequest("DELETE", "/inboxes", {
      auth: true,
      body: { handle: "my-inbox" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: {} })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("DELETE", "/inboxes", {
      body: { handle: "my-inbox" },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — missing handle in body returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("DELETE", "/inboxes", {
      auth: true,
      body: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "handle is required" })
  })
})

// ---------------------------------------------------------------------------
// POST /inboxes/email — receive email (x-inbox-secret required)
// ---------------------------------------------------------------------------

describe("POST /inboxes/email", () => {
  it("happy path — creates inbox entry from email payload", async () => {
    vi.mocked((db as any).execute).mockResolvedValueOnce([MOCK_INBOX])
    const { status, body } = await makeJsonRequest("POST", "/inboxes/email", {
      headers: { "x-inbox-secret": "s3cr3t" },
      body: {
        from: { name: "Alice", address: "alice@example.com" },
        to: { address: "my-inbox@folo.is" },
        subject: "Hello from Alice",
        messageId: "<msgid@example.com>",
        date: "2026-06-24T10:00:00.000Z",
        html: "<p>Hello!</p>",
      },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: {} })
  })

  it("happy path — minimal required fields only (from and subject optional)", async () => {
    vi.mocked((db as any).execute).mockResolvedValueOnce([MOCK_INBOX])
    const { status, body } = await makeJsonRequest("POST", "/inboxes/email", {
      headers: { "x-inbox-secret": "s3cr3t" },
      body: {
        to: { address: "my-inbox@folo.is" },
        messageId: "<msgid@example.com>",
        date: "2026-06-24T10:00:00.000Z",
      },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: {} })
  })

  it("auth failure — missing x-inbox-secret header returns 401", async () => {
    const { status, body } = await makeJsonRequest("POST", "/inboxes/email", {
      body: {
        to: { address: "my-inbox@folo.is" },
        messageId: "<msgid@example.com>",
        date: "2026-06-24T10:00:00.000Z",
      },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401, message: "Missing inbox secret" })
  })

  it("validation error — missing messageId in body returns 400", async () => {
    vi.mocked((db as any).execute).mockResolvedValueOnce([MOCK_INBOX])
    const { status, body } = await makeJsonRequest("POST", "/inboxes/email", {
      headers: { "x-inbox-secret": "s3cr3t" },
      body: {
        to: { address: "my-inbox@folo.is" },
        date: "2026-06-24T10:00:00.000Z",
      },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({
      code: 400,
      message: "messageId, date and to.address are required",
    })
  })

  it("validation error — missing date in body returns 400", async () => {
    vi.mocked((db as any).execute).mockResolvedValueOnce([MOCK_INBOX])
    const { status, body } = await makeJsonRequest("POST", "/inboxes/email", {
      headers: { "x-inbox-secret": "s3cr3t" },
      body: {
        to: { address: "my-inbox@folo.is" },
        messageId: "<msgid@example.com>",
      },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({
      code: 400,
      message: "messageId, date and to.address are required",
    })
  })

  it("validation error — missing to.address in body returns 400", async () => {
    vi.mocked((db as any).execute).mockResolvedValueOnce([MOCK_INBOX])
    const { status, body } = await makeJsonRequest("POST", "/inboxes/email", {
      headers: { "x-inbox-secret": "s3cr3t" },
      body: {
        messageId: "<msgid@example.com>",
        date: "2026-06-24T10:00:00.000Z",
      },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({
      code: 400,
      message: "messageId, date and to.address are required",
    })
  })
})

// ---------------------------------------------------------------------------
// POST /inboxes/webhook — webhook to create inbox entry (x-inbox-secret required)
// ---------------------------------------------------------------------------

describe("POST /inboxes/webhook", () => {
  it("happy path — creates inbox entry from full webhook payload", async () => {
    vi.mocked((db as any).execute).mockResolvedValueOnce([MOCK_INBOX])
    const { status, body } = await makeJsonRequest("POST", "/inboxes/webhook", {
      headers: { "x-inbox-secret": "s3cr3t" },
      body: {
        guid: "entry-guid-001",
        publishedAt: "2026-06-24T10:00:00.000Z",
        title: "Webhook Entry Title",
        content: "<p>Entry content</p>",
        author: "Bob",
        url: "https://example.com/post/1",
        media: null,
        attachments: null,
      },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: {} })
  })

  it("happy path — minimal required fields only (guid + publishedAt)", async () => {
    vi.mocked((db as any).execute).mockResolvedValueOnce([MOCK_INBOX])
    const { status, body } = await makeJsonRequest("POST", "/inboxes/webhook", {
      headers: { "x-inbox-secret": "s3cr3t" },
      body: {
        guid: "entry-guid-002",
        publishedAt: "2026-06-24T10:00:00.000Z",
      },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: {} })
  })

  it("auth failure — missing x-inbox-secret header returns 401", async () => {
    const { status, body } = await makeJsonRequest("POST", "/inboxes/webhook", {
      body: {
        guid: "entry-guid-001",
        publishedAt: "2026-06-24T10:00:00.000Z",
      },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401, message: "Missing inbox secret" })
  })

  it("validation error — missing guid in body returns 400", async () => {
    vi.mocked((db as any).execute).mockResolvedValueOnce([MOCK_INBOX])
    const { status, body } = await makeJsonRequest("POST", "/inboxes/webhook", {
      headers: { "x-inbox-secret": "s3cr3t" },
      body: {
        publishedAt: "2026-06-24T10:00:00.000Z",
      },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "guid and publishedAt are required" })
  })

  it("validation error — missing publishedAt in body returns 400", async () => {
    vi.mocked((db as any).execute).mockResolvedValueOnce([MOCK_INBOX])
    const { status, body } = await makeJsonRequest("POST", "/inboxes/webhook", {
      headers: { "x-inbox-secret": "s3cr3t" },
      body: {
        guid: "entry-guid-001",
      },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "guid and publishedAt are required" })
  })
})
