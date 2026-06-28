import { and, asc, eq } from "drizzle-orm"
import { Hono } from "hono"
import { z } from "zod"

import { db, entriesTable, inboxesTable } from "../db"
import type { AttachmentsModel, MediaModel } from "../db/schema/entries"
import { generateSnowflakeId } from "../lib/id"
import type { AuthVariables } from "../middleware"
import { requireAuth } from "../middleware"

/**
 * Inbox routes
 *
 * GET    /inboxes         — get inbox by handle (auth required)
 * GET    /inboxes/list    — list all inboxes for user (auth required)
 * POST   /inboxes         — create inbox (auth required; secret auto-generated)
 * PUT    /inboxes         — update inbox (auth required)
 * DELETE /inboxes         — delete inbox (auth required)
 * POST   /inboxes/email   — receive email for inbox (x-inbox-secret required)
 * POST   /inboxes/webhook — receive webhook for inbox (x-inbox-secret required)
 */
const app = new Hono<{ Variables: AuthVariables }>()

// ---------------------------------------------------------------------------
// GET /inboxes — get inbox by handle (auth required)
// ---------------------------------------------------------------------------

app.get("/", requireAuth, async (c) => {
  const querySchema = z.object({ handle: z.string() })
  const result = querySchema.safeParse(c.req.query())
  if (!result.success) {
    return c.json({ code: 400, message: "handle is required" }, 400)
  }
  const userId = c.get("session")!.user.id
  const rows = await db
    .select()
    .from(inboxesTable)
    .where(and(eq(inboxesTable.handle, result.data.handle), eq(inboxesTable.userId, userId)))
    .limit(1)
    .execute()
  const inbox = rows[0]
  if (!inbox) return c.json({ code: 404, message: "Inbox not found" }, 404)
  return c.json({ code: 0, data: inbox })
})

// ---------------------------------------------------------------------------
// GET /inboxes/list — list all inboxes (auth required)
// ---------------------------------------------------------------------------

app.get("/list", requireAuth, async (c) => {
  const userId = c.get("session")!.user.id
  const inboxes = await db
    .select()
    .from(inboxesTable)
    .where(eq(inboxesTable.userId, userId))
    .orderBy(asc(inboxesTable.createdAt))
    .execute()
  return c.json({ code: 0, data: inboxes })
})

// ---------------------------------------------------------------------------
// POST /inboxes — create inbox (auth required)
// BUG FIX: body schema was missing `secret` field; now auto-generated server-side
// ---------------------------------------------------------------------------

app.post("/", requireAuth, async (c) => {
  const bodySchema = z.object({
    handle: z.string().min(1).max(50),
    title: z.string().optional(),
  })
  const body = await c.req.json().catch(() => ({}))
  const result = bodySchema.safeParse(body)
  if (!result.success) {
    return c.json({ code: 400, message: "handle is required" }, 400)
  }
  const userId = c.get("session")!.user.id
  const id = generateSnowflakeId()
  const secret = crypto.randomUUID() // auto-generated; returned once in response so client can save it

  const [inbox] = await db
    .insert(inboxesTable)
    .values({ id, userId, handle: result.data.handle, title: result.data.title, secret })
    .onConflictDoNothing()
    .returning()

  if (!inbox) return c.json({ code: 409, message: "Handle already taken" }, 409)
  return c.json({ code: 0, data: inbox }) // inbox.secret included — client must persist it
})

// ---------------------------------------------------------------------------
// PUT /inboxes — update inbox title (auth required)
// ---------------------------------------------------------------------------

app.put("/", requireAuth, async (c) => {
  const bodySchema = z.object({
    handle: z.string(),
    title: z.string(),
  })
  const body = await c.req.json().catch(() => ({}))
  const result = bodySchema.safeParse(body)
  if (!result.success) {
    return c.json({ code: 400, message: "handle and title are required" }, 400)
  }
  const userId = c.get("session")!.user.id
  const [updated] = await db
    .update(inboxesTable)
    .set({ title: result.data.title, updatedAt: new Date() })
    .where(and(eq(inboxesTable.handle, result.data.handle), eq(inboxesTable.userId, userId)))
    .returning()
  if (!updated) return c.json({ code: 404, message: "Inbox not found" }, 404)
  return c.json({ code: 0, data: updated })
})

// ---------------------------------------------------------------------------
// DELETE /inboxes — delete inbox (auth required)
// ---------------------------------------------------------------------------

app.delete("/", requireAuth, async (c) => {
  const bodySchema = z.object({ handle: z.string() })
  const body = await c.req.json().catch(() => ({}))
  const result = bodySchema.safeParse(body)
  if (!result.success) {
    return c.json({ code: 400, message: "handle is required" }, 400)
  }
  const userId = c.get("session")!.user.id
  const [deleted] = await db
    .delete(inboxesTable)
    .where(and(eq(inboxesTable.handle, result.data.handle), eq(inboxesTable.userId, userId)))
    .returning()
  if (!deleted) return c.json({ code: 404, message: "Inbox not found" }, 404)
  return c.json({ code: 0, data: null })
})

// ---------------------------------------------------------------------------
// POST /inboxes/email — receive inbound email (x-inbox-secret identifies inbox)
// ---------------------------------------------------------------------------

app.post("/email", async (c) => {
  const secret = c.req.header("x-inbox-secret")
  if (!secret) {
    return c.json({ code: 401, message: "Missing inbox secret" }, 401)
  }
  const inboxRows = await db
    .select()
    .from(inboxesTable)
    .where(eq(inboxesTable.secret, secret))
    .limit(1)
    .execute()
  const inbox = inboxRows[0]
  if (!inbox) {
    return c.json({ code: 401, message: "Invalid inbox secret" }, 401)
  }

  const bodySchema = z.object({
    from: z.object({ name: z.string().optional(), address: z.string().optional() }).optional(),
    to: z.object({ address: z.string() }),
    subject: z.string().optional(),
    messageId: z.string(),
    date: z.string(),
    html: z.string().optional(),
  })
  const body = await c.req.json().catch(() => ({}))
  const result = bodySchema.safeParse(body)
  if (!result.success) {
    return c.json({ code: 400, message: "messageId, date and to.address are required" }, 400)
  }
  const { from, subject, messageId, date, html } = result.data

  await db.insert(entriesTable).values({
    id: generateSnowflakeId(),
    inboxHandle: inbox.handle,
    feedId: null,
    guid: messageId,
    title: subject ?? "(no subject)",
    content: html,
    author: from?.name ?? from?.address,
    publishedAt: new Date(date),
    insertedAt: new Date(),
  })

  return c.json({ code: 0, data: null })
})

// ---------------------------------------------------------------------------
// POST /inboxes/webhook — receive generic webhook (x-inbox-secret identifies inbox)
// ---------------------------------------------------------------------------

app.post("/webhook", async (c) => {
  const secret = c.req.header("x-inbox-secret")
  if (!secret) {
    return c.json({ code: 401, message: "Missing inbox secret" }, 401)
  }
  const inboxRows = await db
    .select()
    .from(inboxesTable)
    .where(eq(inboxesTable.secret, secret))
    .limit(1)
    .execute()
  const inbox = inboxRows[0]
  if (!inbox) {
    return c.json({ code: 401, message: "Invalid inbox secret" }, 401)
  }

  const bodySchema = z.object({
    guid: z.string(),
    publishedAt: z.string(),
    title: z.string().optional(),
    content: z.string().optional(),
    author: z.string().optional(),
    url: z.string().optional(),
    media: z.unknown().optional(),
    attachments: z.unknown().optional(),
  })
  const body = await c.req.json().catch(() => ({}))
  const result = bodySchema.safeParse(body)
  if (!result.success) {
    return c.json({ code: 400, message: "guid and publishedAt are required" }, 400)
  }
  const { guid, publishedAt, title, content, author, url, media, attachments } = result.data

  await db
    .insert(entriesTable)
    .values({
      id: generateSnowflakeId(),
      inboxHandle: inbox.handle,
      feedId: null,
      guid,
      title,
      content,
      author,
      url,
      media: media as MediaModel[] | undefined,
      attachments: attachments as AttachmentsModel[] | undefined,
      publishedAt: new Date(publishedAt),
      insertedAt: new Date(),
    })
    .onConflictDoNothing() // idempotent: duplicate guid = no-op

  return c.json({ code: 0, data: null })
})

export const inboxesRoute = app
