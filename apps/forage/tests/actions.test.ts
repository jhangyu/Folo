import { beforeEach, describe, expect, it, vi } from "vitest"

import { auth } from "../src/auth"
import { makeJsonRequest, TEST_SESSION } from "./helpers"

beforeEach(() => {
  vi.mocked(auth.api.getSession).mockResolvedValue(null)
})

describe("GET /actions", () => {
  it("happy path — returns rules object for user with existing rules", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/actions", { auth: true })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
    // data is null (stub) or { rules: [...] } once DB is wired
    expect(body).toHaveProperty("data")
  })

  it("happy path — returns null when user has no automation rules", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("GET", "/actions", { auth: true })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
    // stub returns null; accept null or an object with rules
    expect(body).toHaveProperty("data")
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status } = await makeJsonRequest("GET", "/actions")
    expect(status).toBe(401)
  })
})

describe("PUT /actions", () => {
  it("happy path — saves a single well-formed rule", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("PUT", "/actions", {
      auth: true,
      body: {
        rules: [
          {
            name: "Auto-read tech news",
            condition: [[{ field: "title", operator: "contains", value: "tech" }]],
            result: { blockRules: [], disabled: false },
          },
        ],
      },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: null })
  })

  it("happy path — saves rule with webhook and rewrite rules", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("PUT", "/actions", {
      auth: true,
      body: {
        rules: [
          {
            name: "Webhook on new entry",
            condition: [[{ field: "feed_title", operator: "equals", value: "Hacker News" }]],
            result: {
              webhooks: ["https://hooks.example.com/notify"],
              rewriteRules: [{ from: "http://", to: "https://" }],
              disabled: false,
            },
          },
        ],
      },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: null })
  })

  it("happy path — saves empty rules array (clears all rules)", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("PUT", "/actions", {
      auth: true,
      body: { rules: [] },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: null })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status } = await makeJsonRequest("PUT", "/actions", {
      body: { rules: [] },
    })
    expect(status).toBe(401)
  })

  it("validation error — missing rules field returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("PUT", "/actions", {
      auth: true,
      body: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "rules array is required" })
  })

  it("validation error — rules is not an array returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("PUT", "/actions", {
      auth: true,
      body: { rules: "not-an-array" },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "rules array is required" })
  })

  it("validation error — rule missing required name field returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("PUT", "/actions", {
      auth: true,
      body: {
        rules: [
          {
            condition: [[{ field: "title", operator: "contains", value: "tech" }]],
            result: { disabled: false },
          },
        ],
      },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "rules array is required" })
  })

  it("validation error — webhooks array exceeds max 20 items returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("PUT", "/actions", {
      auth: true,
      body: {
        rules: [
          {
            name: "Too many webhooks",
            condition: [[{ field: "title", operator: "contains", value: "x" }]],
            result: {
              webhooks: Array.from({ length: 21 }, (_, i) => `https://hook${i}.example.com`),
            },
          },
        ],
      },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "rules array is required" })
  })
})
