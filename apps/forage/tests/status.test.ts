import { beforeEach, describe, expect, it, vi } from "vitest"

import { auth } from "../src/auth"
import { makeJsonRequest } from "./helpers"

// GET /status/configs is a public endpoint — no session required.
beforeEach(() => {
  vi.mocked(auth.api.getSession).mockResolvedValue(null)
})

// ---------------------------------------------------------------------------
// GET /status/configs — return self-hosted configuration defaults
// ---------------------------------------------------------------------------

describe("GET /status/configs", () => {
  it("returns 200 with code 0 and a data object", async () => {
    const { status, body } = await makeJsonRequest("GET", "/status/configs")
    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(body.data).toBeTypeOf("object")
    expect(body.data).not.toBeNull()
  })

  it("returns boolean false for AI_CHAT_ENABLED", async () => {
    const { body } = await makeJsonRequest("GET", "/status/configs")
    expect(body.data.AI_CHAT_ENABLED).toBe(false)
  })

  it("returns empty array for AI_SHORTCUTS", async () => {
    const { body } = await makeJsonRequest("GET", "/status/configs")
    expect(Array.isArray(body.data.AI_SHORTCUTS)).toBe(true)
    expect(body.data.AI_SHORTCUTS).toHaveLength(0)
  })

  it("returns empty string for ANNOUNCEMENT", async () => {
    const { body } = await makeJsonRequest("GET", "/status/configs")
    expect(body.data.ANNOUNCEMENT).toBe("")
  })

  it("returns correct IMPORTING_TITLE default", async () => {
    const { body } = await makeJsonRequest("GET", "/status/configs")
    expect(body.data.IMPORTING_TITLE).toBe("Import Your Subscriptions")
  })

  it("returns false for INVITATION_ENABLED", async () => {
    const { body } = await makeJsonRequest("GET", "/status/configs")
    expect(body.data.INVITATION_ENABLED).toBe(false)
  })

  it("returns 0 for INVITATION_INTERVAL_DAYS", async () => {
    const { body } = await makeJsonRequest("GET", "/status/configs")
    expect(body.data.INVITATION_INTERVAL_DAYS).toBe(0)
  })

  it("returns false for IS_RSS3_TESTNET", async () => {
    const { body } = await makeJsonRequest("GET", "/status/configs")
    expect(body.data.IS_RSS3_TESTNET).toBe(false)
  })

  it("returns 100 for MAX_ACTIONS", async () => {
    const { body } = await makeJsonRequest("GET", "/status/configs")
    expect(body.data.MAX_ACTIONS).toBe(100)
  })

  it("returns 100 for MAX_INBOXES", async () => {
    const { body } = await makeJsonRequest("GET", "/status/configs")
    expect(body.data.MAX_INBOXES).toBe(100)
  })

  it("returns 100 for MAX_LISTS", async () => {
    const { body } = await makeJsonRequest("GET", "/status/configs")
    expect(body.data.MAX_LISTS).toBe(100)
  })

  it("returns 25000 for MAX_SUBSCRIPTIONS", async () => {
    const { body } = await makeJsonRequest("GET", "/status/configs")
    expect(body.data.MAX_SUBSCRIPTIONS).toBe(25000)
  })

  it("returns 25000 for MAX_TRIAL_USER_FEED_SUBSCRIPTION", async () => {
    const { body } = await makeJsonRequest("GET", "/status/configs")
    expect(body.data.MAX_TRIAL_USER_FEED_SUBSCRIPTION).toBe(25000)
  })

  it("returns 100 for MAX_TRIAL_USER_LIST_SUBSCRIPTION", async () => {
    const { body } = await makeJsonRequest("GET", "/status/configs")
    expect(body.data.MAX_TRIAL_USER_LIST_SUBSCRIPTION).toBe(100)
  })

  it("returns 10 for MAX_WEBHOOKS_PER_ACTION", async () => {
    const { body } = await makeJsonRequest("GET", "/status/configs")
    expect(body.data.MAX_WEBHOOKS_PER_ACTION).toBe(10)
  })

  it("returns false for PAYMENT_ENABLED", async () => {
    const { body } = await makeJsonRequest("GET", "/status/configs")
    expect(body.data.PAYMENT_ENABLED).toBe(false)
  })

  it("returns empty array for PAYMENT_PLAN_LIST", async () => {
    const { body } = await makeJsonRequest("GET", "/status/configs")
    expect(Array.isArray(body.data.PAYMENT_PLAN_LIST)).toBe(true)
    expect(body.data.PAYMENT_PLAN_LIST).toHaveLength(0)
  })

  it("returns empty string for PRODUCT_HUNT_VOTE_URL", async () => {
    const { body } = await makeJsonRequest("GET", "/status/configs")
    expect(body.data.PRODUCT_HUNT_VOTE_URL).toBe("")
  })

  it("returns false for REFERRAL_ENABLED", async () => {
    const { body } = await makeJsonRequest("GET", "/status/configs")
    expect(body.data.REFERRAL_ENABLED).toBe(false)
  })

  it("returns 0 for REFERRAL_REQUIRED_INVITATIONS", async () => {
    const { body } = await makeJsonRequest("GET", "/status/configs")
    expect(body.data.REFERRAL_REQUIRED_INVITATIONS).toBe(0)
  })

  it("returns empty string for REFERRAL_RULE_LINK", async () => {
    const { body } = await makeJsonRequest("GET", "/status/configs")
    expect(body.data.REFERRAL_RULE_LINK).toBe("")
  })

  it("does not include optional MAS_IN_REVIEW_VERSION when not set", async () => {
    const { body } = await makeJsonRequest("GET", "/status/configs")
    expect(body.data.MAS_IN_REVIEW_VERSION).toBeUndefined()
  })

  it("does not include optional STRIPE_PORTAL_LINK when not set", async () => {
    const { body } = await makeJsonRequest("GET", "/status/configs")
    expect(body.data.STRIPE_PORTAL_LINK).toBeUndefined()
  })

  it("works without auth cookie (public endpoint)", async () => {
    const { status, body } = await makeJsonRequest("GET", "/status/configs", { auth: false })
    expect(status).toBe(200)
    expect(body.code).toBe(0)
  })
})
