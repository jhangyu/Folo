import { beforeEach, describe, expect, it, vi } from "vitest"

import { auth } from "../src/auth"
import { makeJsonRequest } from "./helpers"

// All discover endpoints are PUBLIC — no session cookie required.
beforeEach(() => {
  vi.mocked(auth.api.getSession).mockResolvedValue(null)
})

// ---------------------------------------------------------------------------
// POST /discover — search for feeds or lists (public)
// ---------------------------------------------------------------------------

describe("POST /discover", () => {
  it("happy path — returns array when searching feeds by keyword", async () => {
    const { status, body } = await makeJsonRequest("POST", "/discover", {
      body: { keyword: "typescript", target: "feeds" },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it("happy path — returns array when searching lists by keyword", async () => {
    const { status, body } = await makeJsonRequest("POST", "/discover", {
      body: { keyword: "react", target: "lists" },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it("happy path — returns array when no target specified (mixed results)", async () => {
    const { status, body } = await makeJsonRequest("POST", "/discover", {
      body: { keyword: "javascript" },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it("happy path — returns empty array when no results match keyword", async () => {
    const { status, body } = await makeJsonRequest("POST", "/discover", {
      body: { keyword: "zzznoresultsxxx" },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it("validation error — missing keyword in body returns 400", async () => {
    const { status, body } = await makeJsonRequest("POST", "/discover", {
      body: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ error: "keyword is required" })
  })

  it("validation error — invalid target value returns 400", async () => {
    const { status, body } = await makeJsonRequest("POST", "/discover", {
      body: { keyword: "test", target: "invalid" },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ error: "keyword is required" })
  })
})

// ---------------------------------------------------------------------------
// GET /discover/rsshub — browse RSSHub routes by category/namespace (public)
// ---------------------------------------------------------------------------

describe("GET /discover/rsshub", () => {
  it("happy path — returns data when no filters provided", async () => {
    const { status, body } = await makeJsonRequest("GET", "/discover/rsshub", {
      query: {},
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(body.data).toBeDefined()
  })

  it("happy path — filters results by category", async () => {
    const { status, body } = await makeJsonRequest("GET", "/discover/rsshub", {
      query: { category: "social-media" },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(body.data).toBeDefined()
  })

  it("happy path — filters results by namespace", async () => {
    const { status, body } = await makeJsonRequest("GET", "/discover/rsshub", {
      query: { namespace: "twitter" },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(body.data).toBeDefined()
  })

  it("happy path — filters results by lang", async () => {
    const { status, body } = await makeJsonRequest("GET", "/discover/rsshub", {
      query: { lang: "zh-CN" },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(body.data).toBeDefined()
  })

  it("happy path — filters by multiple categories (comma-separated string)", async () => {
    const { status, body } = await makeJsonRequest("GET", "/discover/rsshub", {
      query: { categories: "social-media,tech-news" },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(body.data).toBeDefined()
  })

  it("happy path — filters by namespace and lang together", async () => {
    const { status, body } = await makeJsonRequest("GET", "/discover/rsshub", {
      query: { namespace: "github", lang: "en" },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(body.data).toBeDefined()
  })
})

// ---------------------------------------------------------------------------
// GET /discover/rsshub/route — get specific RSSHub route details (public)
// ---------------------------------------------------------------------------

describe("GET /discover/rsshub/route", () => {
  it("happy path — returns route definition for a valid RSSHub route", async () => {
    const { status, body } = await makeJsonRequest("GET", "/discover/rsshub/route", {
      query: { route: "/github/trending/daily/javascript" },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(body.data).toBeDefined()
  })

  it("happy path — returns route definition for a namespace root route", async () => {
    const { status, body } = await makeJsonRequest("GET", "/discover/rsshub/route", {
      query: { route: "/twitter/user/:id" },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(body.data).toBeDefined()
  })

  it("validation error — missing route query param returns 400", async () => {
    const { status, body } = await makeJsonRequest("GET", "/discover/rsshub/route", {
      query: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ error: "route is required" })
  })

  it("validation error — route exceeding 500 chars returns 400", async () => {
    const { status, body } = await makeJsonRequest("GET", "/discover/rsshub/route", {
      query: { route: "/".repeat(501) },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ error: "route is required" })
  })
})

// ---------------------------------------------------------------------------
// GET /discover/rsshub-analytics — get RSSHub analytics data (public)
// ---------------------------------------------------------------------------

describe("GET /discover/rsshub-analytics", () => {
  it("happy path — returns analytics data with no params required", async () => {
    const { status, body } = await makeJsonRequest("GET", "/discover/rsshub-analytics", {
      query: {},
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(body.data).toBeDefined()
  })
})
