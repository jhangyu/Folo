import { Hono } from "hono"
import { describe, expect, it } from "vitest"

import { aiTaskRoute } from "../src/routes/ai-task"

// Build a self-contained app mounting only the AI-task stub routes.
// (The main index.ts mount is handled by the integrator; these tests verify
// the route module in isolation.)
const testApp = new Hono()
testApp.route("/ai-tasks", aiTaskRoute)

async function req(method: string, path: string): Promise<{ status: number; body: any }> {
  const res = await testApp.request(`http://localhost${path}`, {
    method: method.toUpperCase(),
  })
  const body = await res.json().catch(() => null)
  return { status: res.status, body }
}

const EXPECTED_BODY = {
  code: 501,
  message: "AI task features are not available in self-hosted mode",
}

// ---------------------------------------------------------------------------
// GET /ai-tasks (list)
// ---------------------------------------------------------------------------
describe("GET /ai-tasks", () => {
  it("returns 501 with AI task unavailable message", async () => {
    const { status, body } = await req("GET", "/ai-tasks")
    expect(status).toBe(501)
    expect(body).toEqual(EXPECTED_BODY)
  })
})

// ---------------------------------------------------------------------------
// GET /ai-tasks/:id (get)
// ---------------------------------------------------------------------------
describe("GET /ai-tasks/:id", () => {
  it("returns 501 with AI task unavailable message", async () => {
    const { status, body } = await req("GET", "/ai-tasks/some-id")
    expect(status).toBe(501)
    expect(body).toEqual(EXPECTED_BODY)
  })
})

// ---------------------------------------------------------------------------
// POST /ai-tasks (create)
// ---------------------------------------------------------------------------
describe("POST /ai-tasks", () => {
  it("returns 501 with AI task unavailable message", async () => {
    const { status, body } = await req("POST", "/ai-tasks")
    expect(status).toBe(501)
    expect(body).toEqual(EXPECTED_BODY)
  })
})

// ---------------------------------------------------------------------------
// PUT /ai-tasks/:id (update)
// ---------------------------------------------------------------------------
describe("PUT /ai-tasks/:id", () => {
  it("returns 501 with AI task unavailable message", async () => {
    const { status, body } = await req("PUT", "/ai-tasks/some-id")
    expect(status).toBe(501)
    expect(body).toEqual(EXPECTED_BODY)
  })
})

// ---------------------------------------------------------------------------
// DELETE /ai-tasks/:id (delete)
// ---------------------------------------------------------------------------
describe("DELETE /ai-tasks/:id", () => {
  it("returns 501 with AI task unavailable message", async () => {
    const { status, body } = await req("DELETE", "/ai-tasks/some-id")
    expect(status).toBe(501)
    expect(body).toEqual(EXPECTED_BODY)
  })
})

// ---------------------------------------------------------------------------
// POST /ai-tasks/:id/test-run
// ---------------------------------------------------------------------------
describe("POST /ai-tasks/:id/test-run", () => {
  it("returns 501 with AI task unavailable message", async () => {
    const { status, body } = await req("POST", "/ai-tasks/some-id/test-run")
    expect(status).toBe(501)
    expect(body).toEqual(EXPECTED_BODY)
  })
})

// ---------------------------------------------------------------------------
// Unknown sub-paths — should fall through to 404
// ---------------------------------------------------------------------------
describe("unknown sub-paths", () => {
  it("GET /ai-tasks/unknown/extra returns 404", async () => {
    const { status } = await req("GET", "/ai-tasks/unknown/extra/path")
    expect(status).toBe(404)
  })

  it("PATCH /ai-tasks returns 404 (method not registered)", async () => {
    const { status } = await req("PATCH", "/ai-tasks/some-id")
    expect(status).toBe(404)
  })
})
