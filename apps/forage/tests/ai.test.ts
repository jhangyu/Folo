import { Hono } from "hono"
import { describe, expect, it } from "vitest"

import { aiRoute } from "../src/routes/ai"

// Build a self-contained app mounting only the AI stub routes.
// (The main index.ts mount is handled by the integrator; these tests verify
// the route module in isolation.)
const testApp = new Hono()
testApp.route("/ai", aiRoute)

async function req(method: string, path: string): Promise<{ status: number; body: any }> {
  const res = await testApp.request(`http://localhost${path}`, {
    method: method.toUpperCase(),
  })
  const body = await res.json().catch(() => null)
  return { status: res.status, body }
}

const EXPECTED_BODY = {
  code: 501,
  message: "AI features are not available in self-hosted mode",
}

// ---------------------------------------------------------------------------
// POST /ai/chat
// ---------------------------------------------------------------------------
describe("POST /ai/chat", () => {
  it("returns 501 with AI unavailable message", async () => {
    const { status, body } = await req("POST", "/ai/chat")
    expect(status).toBe(501)
    expect(body).toEqual(EXPECTED_BODY)
  })
})

// ---------------------------------------------------------------------------
// GET /ai/summary
// ---------------------------------------------------------------------------
describe("GET /ai/summary", () => {
  it("returns 501 with AI unavailable message", async () => {
    const { status, body } = await req("GET", "/ai/summary")
    expect(status).toBe(501)
    expect(body).toEqual(EXPECTED_BODY)
  })
})

// ---------------------------------------------------------------------------
// POST /ai/translation/batch
// ---------------------------------------------------------------------------
describe("POST /ai/translation/batch", () => {
  it("returns 501 with AI unavailable message", async () => {
    const { status, body } = await req("POST", "/ai/translation/batch")
    expect(status).toBe(501)
    expect(body).toEqual(EXPECTED_BODY)
  })
})

// ---------------------------------------------------------------------------
// POST /ai/summary-title
// ---------------------------------------------------------------------------
describe("POST /ai/summary-title", () => {
  it("returns 501 with AI unavailable message", async () => {
    const { status, body } = await req("POST", "/ai/summary-title")
    expect(status).toBe(501)
    expect(body).toEqual(EXPECTED_BODY)
  })
})

// ---------------------------------------------------------------------------
// GET /ai/chat/config
// ---------------------------------------------------------------------------
describe("GET /ai/chat/config", () => {
  it("returns 501 with AI unavailable message", async () => {
    const { status, body } = await req("GET", "/ai/chat/config")
    expect(status).toBe(501)
    expect(body).toEqual(EXPECTED_BODY)
  })
})

// ---------------------------------------------------------------------------
// Unknown sub-paths — should fall through to 404
// ---------------------------------------------------------------------------
describe("unknown sub-paths", () => {
  it("GET /ai/unknown returns 404", async () => {
    const { status } = await req("GET", "/ai/unknown-endpoint")
    expect(status).toBe(404)
  })

  it("POST /ai/unknown returns 404", async () => {
    const { status } = await req("POST", "/ai/unknown-endpoint")
    expect(status).toBe(404)
  })
})
