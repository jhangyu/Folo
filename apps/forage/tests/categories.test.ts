import { beforeEach, describe, expect, it, vi } from "vitest"

import { auth } from "../src/auth"
import { makeJsonRequest, TEST_SESSION } from "./helpers"

beforeEach(() => {
  vi.mocked(auth.api.getSession).mockResolvedValue(null)
})

describe("PATCH /categories", () => {
  it("happy path — renames category for given feedIdList", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("PATCH", "/categories", {
      auth: true,
      body: { feedIdList: ["feed_abc123", "feed_def456"], category: "Tech" },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: null })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status } = await makeJsonRequest("PATCH", "/categories", {
      body: { feedIdList: ["feed_abc123"], category: "Tech" },
    })
    expect(status).toBe(401)
  })

  it("validation error — missing category field returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("PATCH", "/categories", {
      auth: true,
      body: { feedIdList: ["feed_abc123"] },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "feedIdList and category are required" })
  })

  it("validation error — missing feedIdList field returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("PATCH", "/categories", {
      auth: true,
      body: { category: "Tech" },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "feedIdList and category are required" })
  })

  it("validation error — empty body returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("PATCH", "/categories", {
      auth: true,
      body: {},
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "feedIdList and category are required" })
  })
})

describe("DELETE /categories", () => {
  it("happy path — deletes category without removing subscriptions", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("DELETE", "/categories", {
      auth: true,
      body: { feedIdList: ["feed_abc123", "feed_def456"], deleteSubscriptions: false },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: null })
  })

  it("happy path — deletes category and removes subscriptions", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("DELETE", "/categories", {
      auth: true,
      body: { feedIdList: ["feed_abc123"], deleteSubscriptions: true },
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: null })
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const { status } = await makeJsonRequest("DELETE", "/categories", {
      body: { feedIdList: ["feed_abc123"], deleteSubscriptions: false },
    })
    expect(status).toBe(401)
  })

  it("validation error — missing deleteSubscriptions field returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("DELETE", "/categories", {
      auth: true,
      body: { feedIdList: ["feed_abc123"] },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({
      code: 400,
      message: "feedIdList and deleteSubscriptions are required",
    })
  })

  it("validation error — missing feedIdList field returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const { status, body } = await makeJsonRequest("DELETE", "/categories", {
      auth: true,
      body: { deleteSubscriptions: true },
    })
    expect(status).toBe(400)
    expect(body).toMatchObject({
      code: 400,
      message: "feedIdList and deleteSubscriptions are required",
    })
  })
})
