import { Hono } from "hono"

const statusApp = new Hono()

// GET /status/configs — return self-hosted server configuration defaults
// This is a public endpoint (no auth required); mobile app fetches on startup.
statusApp.get("/configs", (c) => {
  return c.json({
    code: 0,
    data: {
      AI_CHAT_ENABLED: false,
      AI_SHORTCUTS: [],
      ANNOUNCEMENT: "",
      IMPORTING_TITLE: "Import Your Subscriptions",
      INVITATION_ENABLED: false,
      INVITATION_INTERVAL_DAYS: 0,
      IS_RSS3_TESTNET: false,
      MAX_ACTIONS: 100,
      MAX_INBOXES: 100,
      MAX_LISTS: 100,
      MAX_SUBSCRIPTIONS: 25000,
      MAX_TRIAL_USER_FEED_SUBSCRIPTION: 25000,
      MAX_TRIAL_USER_LIST_SUBSCRIPTION: 100,
      MAX_WEBHOOKS_PER_ACTION: 10,
      PAYMENT_ENABLED: false,
      PAYMENT_PLAN_LIST: [],
      PRODUCT_HUNT_VOTE_URL: "",
      REFERRAL_ENABLED: false,
      REFERRAL_REQUIRED_INVITATIONS: 0,
      REFERRAL_RULE_LINK: "",
    },
  })
})

export const statusRoute = statusApp
