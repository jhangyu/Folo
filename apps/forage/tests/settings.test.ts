import { beforeEach, describe, expect, it, vi } from "vitest"

import { auth } from "../src/auth"
import { makeJsonRequest, TEST_SESSION } from "./helpers"

beforeEach(() => {
  vi.mocked(auth.api.getSession).mockResolvedValue(null)
})

// ---------------------------------------------------------------------------
// GET /settings
// ---------------------------------------------------------------------------
describe("GET /settings", () => {
  it("happy path — returns settings object with all tabs", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/settings", {
      auth: true,
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
    expect(body.settings).toHaveProperty("appearance")
    expect(body.settings).toHaveProperty("general")
    expect(body.settings).toHaveProperty("ai")
    expect(body.updated).toBeDefined()
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("GET", "/settings")
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })
})

// ---------------------------------------------------------------------------
// PATCH /settings
// ---------------------------------------------------------------------------
describe("PATCH /settings", () => {
  it("happy path — update appearance tab settings", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const payload = {
      wideMode: false,
      customCSS: "",
      uiTextSize: 16,
      entryColWidth: 356,
    }
    const { status, body } = await makeJsonRequest("PATCH", "/settings", {
      auth: true,
      body: { tab: "appearance", payload },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(body.settings).toBeDefined()
    expect(body.settings.appearance).toBeDefined()
    expect(body.updated).toBeDefined()
    expect(body.updated.appearance).toBeDefined()
  })

  it("happy path — update general tab settings", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const payload = {
      summary: false,
      autoGroup: true,
      unreadOnly: true,
      scrollMarkUnread: true,
    }
    const { status, body } = await makeJsonRequest("PATCH", "/settings", {
      auth: true,
      body: { tab: "general", payload },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(body.settings).toBeDefined()
    expect(body.settings.general).toBeDefined()
    expect(body.updated).toBeDefined()
    expect(body.updated.general).toBeDefined()
  })

  it("happy path — update ai tab settings", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const payload = {
      shortcuts: [],
    }
    const { status, body } = await makeJsonRequest("PATCH", "/settings", {
      auth: true,
      body: { tab: "ai", payload },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(body.settings).toBeDefined()
    expect(body.settings.ai).toBeDefined()
    expect(body.updated).toBeDefined()
    expect(body.updated.ai).toBeDefined()
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status, body } = await makeJsonRequest("PATCH", "/settings", {
      body: { tab: "appearance", payload: { wideMode: true } },
    })
    expect(status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — unknown tab value returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("PATCH", "/settings", {
      auth: true,
      body: { tab: "notifications", payload: {} },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Invalid request body" })
  })

  it("validation error — missing tab field returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("PATCH", "/settings", {
      auth: true,
      body: { payload: { wideMode: true } },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Invalid request body" })
  })

  it("validation error — payload is not an object returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("PATCH", "/settings", {
      auth: true,
      body: { tab: "appearance", payload: "not-an-object" },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Invalid request body" })
  })
})
