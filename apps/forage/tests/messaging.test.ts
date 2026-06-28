import { beforeEach, describe, expect, it, vi } from "vitest"

import { auth } from "../src/auth"
import { makeJsonRequest, TEST_SESSION } from "./helpers"

beforeEach(() => {
  vi.mocked(auth.api.getSession).mockResolvedValue(null)
})

// ---------------------------------------------------------------------------
// POST /messaging/token
// ---------------------------------------------------------------------------
describe("POST /messaging/token", () => {
  it("happy path — register web push token returns { registered: true }", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/messaging/token", {
      auth: true,
      body: { token: "fcm_web_token_abc123", channel: "web" },
    })
    expect(status).toBe(200)
    expect(body).toEqual({ code: 0, data: { registered: true } })
  })

  it("happy path — register iOS push token", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/messaging/token", {
      auth: true,
      body: { token: "apns_ios_token_xyz789", channel: "ios" },
    })
    expect(status).toBe(200)
    expect(body).toEqual({ code: 0, data: { registered: true } })
  })

  it("happy path — register Android push token", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/messaging/token", {
      auth: true,
      body: { token: "fcm_android_token_def456", channel: "android" },
    })
    expect(status).toBe(200)
    expect(body).toEqual({ code: 0, data: { registered: true } })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("POST", "/messaging/token", {
      body: { token: "fcm_web_token_abc123", channel: "web" },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — missing token field returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/messaging/token", {
      auth: true,
      body: { channel: "web" },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Invalid request body" })
  })

  it("validation error — missing channel field returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/messaging/token", {
      auth: true,
      body: { token: "fcm_web_token_abc123" },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Invalid request body" })
  })

  it("validation error — invalid channel value returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/messaging/token", {
      auth: true,
      body: { token: "some_token", channel: "desktop" },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Invalid request body" })
  })

  it("validation error — empty token string returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/messaging/token", {
      auth: true,
      body: { token: "", channel: "web" },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Invalid request body" })
  })
})

// ---------------------------------------------------------------------------
// GET /messaging/tokens
// ---------------------------------------------------------------------------
describe("GET /messaging/tokens", () => {
  it("happy path — returns empty array when no tokens registered", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/messaging/tokens", {
      auth: true,
    })
    expect(status).toBe(200)
    expect(body).toEqual({ code: 0, data: [] })
  })

  it("happy path — returns array of token objects with token, channel, createdAt shape", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/messaging/tokens", {
      auth: true,
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
    expect(Array.isArray(body.data)).toBe(true)
    // When the stub returns items, each should have token, channel, createdAt fields
    for (const item of body.data) {
      expect(item).toHaveProperty("token")
      expect(item).toHaveProperty("channel")
      expect(item).toHaveProperty("createdAt")
    }
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("GET", "/messaging/tokens")
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })
})

// ---------------------------------------------------------------------------
// POST /messaging/test
// ---------------------------------------------------------------------------
describe("POST /messaging/test", () => {
  it("happy path — sends test notification and returns { sent: true }", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/messaging/test", {
      auth: true,
      body: { channel: "web" },
    })
    expect(status).toBe(200)
    expect(body).toEqual({ code: 0, data: { sent: true } })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("POST", "/messaging/test", {
      body: { channel: "web" },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — missing channel field returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/messaging/test", {
      auth: true,
      body: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Invalid request body" })
  })

  it("validation error — empty channel string returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("POST", "/messaging/test", {
      auth: true,
      body: { channel: "" },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Invalid request body" })
  })
})
