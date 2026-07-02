import { beforeEach, describe, expect, it, vi } from "vitest"

import { auth } from "../src/auth"
import { makeJsonRequest } from "./helpers"

// All trending endpoints are PUBLIC — no session cookie required.
beforeEach(() => {
  vi.mocked(auth.api.getSession).mockResolvedValue(null)
})

// ---------------------------------------------------------------------------
// GET /trending/feeds — get trending feeds (public, cached 5 min)
// ---------------------------------------------------------------------------

describe("GET /trending/feeds", () => {
  it("happy path — returns array with default params", async () => {
    const { status, body } = await makeJsonRequest("GET", "/trending/feeds", {
      query: {},
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it("happy path — returns array filtered by range 1d", async () => {
    const { status, body } = await makeJsonRequest("GET", "/trending/feeds", {
      query: { range: "1d" },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it("happy path — returns array filtered by range 3d", async () => {
    const { status, body } = await makeJsonRequest("GET", "/trending/feeds", {
      query: { range: "3d" },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it("happy path — returns array filtered by range 7d", async () => {
    const { status, body } = await makeJsonRequest("GET", "/trending/feeds", {
      query: { range: "7d" },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it("happy path — returns array filtered by range 30d", async () => {
    const { status, body } = await makeJsonRequest("GET", "/trending/feeds", {
      query: { range: "30d" },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it("happy path — returns array filtered by view type", async () => {
    const { status, body } = await makeJsonRequest("GET", "/trending/feeds", {
      query: { view: "0" },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it("happy path — returns array filtered by English language", async () => {
    const { status, body } = await makeJsonRequest("GET", "/trending/feeds", {
      query: { language: "eng" },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it("happy path — returns array filtered by Chinese language", async () => {
    const { status, body } = await makeJsonRequest("GET", "/trending/feeds", {
      query: { language: "cmn" },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it("happy path — uses custom limit to restrict result count", async () => {
    const { status, body } = await makeJsonRequest("GET", "/trending/feeds", {
      query: { limit: "5" },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it("happy path — combines range, view, language and limit filters", async () => {
    const { status, body } = await makeJsonRequest("GET", "/trending/feeds", {
      query: { range: "7d", view: "1", language: "eng", limit: "10" },
    })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it("validation error — invalid range value returns 400", async () => {
    const { status, body } = await makeJsonRequest("GET", "/trending/feeds", {
      query: { range: "2d" },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ error: "Invalid query parameters" })
  })

  it("validation error — invalid language value returns 400", async () => {
    const { status, body } = await makeJsonRequest("GET", "/trending/feeds", {
      query: { language: "fra" },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ error: "Invalid query parameters" })
  })

  it("validation error — view out of range (>7) returns 400", async () => {
    const { status, body } = await makeJsonRequest("GET", "/trending/feeds", {
      query: { view: "8" },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ error: "Invalid query parameters" })
  })

  it("validation error — limit exceeding max (100) returns 400", async () => {
    const { status, body } = await makeJsonRequest("GET", "/trending/feeds", {
      query: { limit: "101" },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ error: "Invalid query parameters" })
  })

  it("validation error — non-numeric limit returns 400", async () => {
    const { status, body } = await makeJsonRequest("GET", "/trending/feeds", {
      query: { limit: "all" },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ error: "Invalid query parameters" })
  })
})
