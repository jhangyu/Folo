import { and, eq } from "drizzle-orm"
import { Hono } from "hono"
import { z } from "zod"

import { db, pushTokensTable } from "../db"
import { generateSnowflakeId } from "../lib/id"
import type { AuthVariables } from "../middleware"
import { requireAuth } from "../middleware"

/**
 * Push Notification (Messaging) routes
 *
 * POST /messaging/        — register a push notification token (alias for POST /token)
 * GET  /messaging/        — list registered tokens for the user (alias for GET /tokens)
 * DELETE /messaging/      — delete a push token by userId + channel
 * POST /messaging/token   — register a push notification token
 * GET  /messaging/tokens  — list registered tokens for the user
 * POST /messaging/test    — send a test push notification
 * GET  /messaging/test    — send a test push notification (channel via query param)
 *
 * API spec reference: section 17 (Push Notifications)
 */
const app = new Hono<{ Variables: AuthVariables }>()

app.use("/*", requireAuth)

// ---------------------------------------------------------------------------
// Zod schemas
// ---------------------------------------------------------------------------

const registerTokenBodySchema = z.object({
  token: z.string().min(1),
  channel: z.enum(["web", "ios", "android"]),
})

const testPushBodySchema = z.object({
  channel: z.string().min(1),
})

// ---------------------------------------------------------------------------
// POST /messaging/  — register push token (SDK alias for /token)
// ---------------------------------------------------------------------------

app.post("/", async (c) => {
  const session = c.get("session")!
  const userId = session.user.id

  const rawBody = await c.req.json().catch(() => null)
  const parsed = registerTokenBodySchema.safeParse(rawBody)
  if (!parsed.success) {
    return c.json({ code: 400, message: "Invalid request body", errors: parsed.error.issues }, 400)
  }

  const { token, channel } = parsed.data

  await db
    .insert(pushTokensTable)
    .values({ id: generateSnowflakeId(), userId, token, channel })
    .onConflictDoUpdate({
      target: pushTokensTable.token,
      set: { userId, channel },
    })
    .execute()

  return c.json({ code: 0, data: { registered: true } })
})

// ---------------------------------------------------------------------------
// GET /messaging/  — list registered tokens (SDK alias for /tokens)
// ---------------------------------------------------------------------------

app.get("/", async (c) => {
  const session = c.get("session")!
  const userId = session.user.id

  const tokens = await db
    .select()
    .from(pushTokensTable)
    .where(eq(pushTokensTable.userId, userId))
    .execute()

  return c.json({ code: 0, data: tokens })
})

// ---------------------------------------------------------------------------
// DELETE /messaging/  — delete push token by userId + channel
// ---------------------------------------------------------------------------

app.delete("/", async (c) => {
  const session = c.get("session")!
  const userId = session.user.id

  const rawBody = await c.req.json().catch(() => null)
  const parsed = testPushBodySchema.safeParse(rawBody)
  if (!parsed.success) {
    return c.json({ code: 400, message: "Invalid request body", errors: parsed.error.issues }, 400)
  }

  const { channel } = parsed.data

  await db
    .delete(pushTokensTable)
    .where(
      and(
        eq(pushTokensTable.userId, userId),
        eq(pushTokensTable.channel, channel as "web" | "ios" | "android"),
      ),
    )
    .execute()

  return c.json({ code: 0, data: { deleted: true } })
})

// ---------------------------------------------------------------------------
// POST /messaging/token  — register push token
// ---------------------------------------------------------------------------

app.post("/token", async (c) => {
  const session = c.get("session")!
  const userId = session.user.id

  const rawBody = await c.req.json().catch(() => null)
  const parsed = registerTokenBodySchema.safeParse(rawBody)
  if (!parsed.success) {
    return c.json({ code: 400, message: "Invalid request body", errors: parsed.error.issues }, 400)
  }

  const { token, channel } = parsed.data

  await db
    .insert(pushTokensTable)
    .values({ id: generateSnowflakeId(), userId, token, channel })
    .onConflictDoUpdate({
      target: pushTokensTable.token,
      set: { userId, channel },
    })
    .execute()

  return c.json({ code: 0, data: { registered: true } })
})

// ---------------------------------------------------------------------------
// GET /messaging/tokens  — list registered tokens
// ---------------------------------------------------------------------------

app.get("/tokens", async (c) => {
  const session = c.get("session")!
  const userId = session.user.id

  const tokens = await db
    .select()
    .from(pushTokensTable)
    .where(eq(pushTokensTable.userId, userId))
    .execute()

  return c.json({ code: 0, data: tokens })
})

// ---------------------------------------------------------------------------
// POST /messaging/test  — send test push notification
// ---------------------------------------------------------------------------

app.post("/test", async (c) => {
  const session = c.get("session")!
  const userId = session.user.id

  const rawBody = await c.req.json().catch(() => null)
  const parsed = testPushBodySchema.safeParse(rawBody)
  if (!parsed.success) {
    return c.json({ code: 400, message: "Invalid request body", errors: parsed.error.issues }, 400)
  }

  const { channel } = parsed.data

  // Intentional no-op: no FCM/APNs configured
  // userId and channel would be used when push service is integrated
  void userId
  void channel

  return c.json({ code: 0, data: { sent: true } })
})

// ---------------------------------------------------------------------------
// GET /messaging/test  — send test push notification (channel via query param)
// ---------------------------------------------------------------------------

app.get("/test", async (c) => {
  const session = c.get("session")!
  const userId = session.user.id

  const channel = c.req.query("channel")
  const parsed = testPushBodySchema.safeParse({ channel })
  if (!parsed.success) {
    return c.json({ code: 400, message: "Invalid query param", errors: parsed.error.issues }, 400)
  }

  // Intentional no-op: no FCM/APNs configured
  void userId
  void parsed.data.channel

  return c.json({ code: 0, data: { sent: true } })
})

export const messagingRoute = app
