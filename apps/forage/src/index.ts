import { serve } from "@hono/node-server"
import { serveStatic } from "@hono/node-server/serve-static"
import type { Context } from "hono"
import { Hono } from "hono"
import { logger } from "hono/logger"
import { rateLimiter } from "hono-rate-limiter"

import { migrateDatabase } from "./db/migrate"
import { env } from "./env"
import { startBoss, stopBoss } from "./lib/boss"
import { registerFeedCrawler } from "./lib/feed-crawler"
import { authMiddleware, corsMiddleware, errorHandler, notFoundHandler } from "./middleware"
import { actionsRoute } from "./routes/actions"
import { aiRoute } from "./routes/ai"
import { aiTaskRoute } from "./routes/ai-task"
import { authRoute } from "./routes/auth"
import { categoriesRoute } from "./routes/categories"
import { collectionsRoute } from "./routes/collections"
import { discoverRoute } from "./routes/discover"
import { entriesRoute } from "./routes/entries"
import { feedsRoute } from "./routes/feeds"
import { imageProxyRoute } from "./routes/image-proxy"
import { inboxesRoute } from "./routes/inboxes"
import { listsRoute } from "./routes/lists"
import { messagingRoute } from "./routes/messaging"
import { profilesRoute } from "./routes/profiles"
import { readsRoute } from "./routes/reads"
import { rsshubRoute } from "./routes/rsshub"
import { settingsRoute } from "./routes/settings"
import { siteIconRoute } from "./routes/site-icon"
import { statusRoute } from "./routes/status"
import { subscriptionsRoute } from "./routes/subscriptions"
import { trendingRoute } from "./routes/trending"
import { uploadRoute } from "./routes/upload"

const app = new Hono()

// Global middleware
app.use("*", corsMiddleware)
app.use("*", logger())

// Rate limiting — applied after CORS, before auth and route mounts
// Only trust x-forwarded-for when the request originates from a known proxy IP
// (configured via TRUSTED_PROXY_IPS). Fall back to the raw socket address.
const getClientIp = (c: Context): string => {
  const req = (c.env as { incoming?: { socket?: { remoteAddress?: string } } }).incoming
  const socketIp = req?.socket?.remoteAddress ?? ""

  const trustedProxies = env.TRUSTED_PROXY_IPS
  if (socketIp && trustedProxies.length > 0 && trustedProxies.includes(socketIp)) {
    const forwarded = c.req.header("x-forwarded-for")
    const firstIp = forwarded?.split(",")[0]?.trim()
    if (firstIp) return firstIp
  }

  return socketIp || "anonymous"
}

app.use(
  "/better-auth/*",
  rateLimiter({
    windowMs: 15 * 60 * 1000, // 15 minutes
    limit: 100,
    keyGenerator: getClientIp,
  }),
)
app.use(
  "*",
  rateLimiter({
    windowMs: 60 * 1000, // 1 minute
    limit: 200,
    keyGenerator: getClientIp,
  }),
)

// Image proxy — before auth (public, no login required)
app.route("/image-proxy", imageProxyRoute)
// Site icon proxy — before auth (public, no login required)
app.route("/site-icon", siteIconRoute)

app.use("*", authMiddleware)

// Static file serving
app.use("/uploads/*", serveStatic({ root: "./data" }))

// Mount route modules
app.route("/better-auth", authRoute)
app.route("/feeds", feedsRoute)
app.route("/subscriptions", subscriptionsRoute)
app.route("/categories", categoriesRoute)
app.route("/lists", listsRoute)
app.route("/entries", entriesRoute)
app.route("/reads", readsRoute)
app.route("/collections", collectionsRoute)
app.route("/actions", actionsRoute)
app.route("/inboxes", inboxesRoute)
app.route("/discover", discoverRoute)
app.route("/trending", trendingRoute)
app.route("/profiles", profilesRoute)
app.route("/settings", settingsRoute)
app.route("/upload", uploadRoute)
app.route("/messaging", messagingRoute)
app.route("/status", statusRoute)
app.route("/rsshub", rsshubRoute)
app.route("/ai/task", aiTaskRoute)
app.route("/ai", aiRoute)

// Health check
app.get("/health", (c) => c.json({ status: "ok", timestamp: new Date().toISOString() }))

// Stub routes — analytics/tracking/wallet endpoints that production has but self-hosted doesn't need
app.post("/data/g", (c) => c.json({ ok: true }))
app.get("/wallets", (c) => c.json({ code: 0, data: [] }))
app.post("/e/", (c) => c.json({ status: 1 }))
app.post("/decide/", (c) => c.json({ featureFlags: {} }))
app.post("/batch/", (c) => c.json({ status: 1 }))
app.all("/flags/*", (c) => c.json({ featureFlags: {} }))
app.all("/static/*", (c) => c.text(""))
app.all("/array/*", (c) => c.json({}))

// Error handling
app.onError(errorHandler)
app.notFound(notFoundHandler)

async function startServer() {
  await migrateDatabase()

  startBoss()
    .then(() => registerFeedCrawler())
    .then(() => console.info("feed crawler registered"))
    .catch((err) => console.error("pg-boss/crawler start failed:", err))

  serve(
    {
      fetch: app.fetch,
      port: env.PORT,
    },
    (info) => {
      console.info(`🚀 Server running at http://localhost:${info.port}`)
      console.info(`   Environment: ${env.NODE_ENV}`)
    },
  )
}

if (process.env.NODE_ENV !== "test") {
  startServer().catch((error) => {
    console.error("server startup failed:", error)
    throw error
  })
}

// Graceful shutdown: let pg-boss finish in-flight jobs before the process exits on deploy.
let shuttingDown = false
async function shutdown(signal: NodeJS.Signals) {
  if (shuttingDown) return
  shuttingDown = true
  console.info(`${signal} received, shutting down gracefully...`)
  try {
    await stopBoss()
  } catch (error) {
    console.error("Error stopping pg-boss:", error)
  } finally {
    // eslint-disable-next-line unicorn/no-process-exit -- intentional process lifecycle exit after graceful shutdown
    process.exit(0)
  }
}

process.on("SIGTERM", () => void shutdown("SIGTERM"))
process.on("SIGINT", () => void shutdown("SIGINT"))

export default app
