import { and, count, eq } from "drizzle-orm"
import { Hono } from "hono"
import { z } from "zod"

import { db, rsshubTable, rsshubUsageTable, usersTable } from "../db"
import { generateSnowflakeId } from "../lib/id"
import type { AuthVariables } from "../middleware"
import { requireAuth } from "../middleware"

const app = new Hono<{ Variables: AuthVariables }>()

app.use("/*", requireAuth)

// -------------------------------------------------------------------------
// GET /rsshub/list — list RSSHub instances owned by the current user
// -------------------------------------------------------------------------
app.get("/list", async (c) => {
  const userId = c.get("session")!.user.id

  const rows = await db
    .select({
      id: rsshubTable.id,
      ownerUserId: rsshubTable.ownerUserId,
      price: rsshubTable.price,
      userLimit: rsshubTable.userLimit,
      description: rsshubTable.description,
      errorMessage: rsshubTable.errorMessage,
      errorAt: rsshubTable.errorAt,
      userCount: count(rsshubUsageTable.id),
      ownerId: usersTable.id,
      ownerHandle: usersTable.handle,
      ownerName: usersTable.name,
      ownerImage: usersTable.image,
    })
    .from(rsshubTable)
    .leftJoin(usersTable, eq(usersTable.id, rsshubTable.ownerUserId))
    .leftJoin(rsshubUsageTable, eq(rsshubUsageTable.rsshubId, rsshubTable.id))
    .where(eq(rsshubTable.ownerUserId, userId))
    .groupBy(rsshubTable.id, usersTable.id)
    .execute()

  const data = rows.map((row) => ({
    id: row.id,
    ownerUserId: row.ownerUserId,
    price: row.price,
    userLimit: row.userLimit,
    description: row.description,
    errorMessage: row.errorMessage,
    errorAt: row.errorAt ? row.errorAt.toISOString() : null,
    userCount: row.userCount,
    owner: row.ownerId
      ? {
          id: row.ownerId,
          handle: row.ownerHandle,
          name: row.ownerName,
          image: row.ownerImage,
        }
      : null,
  }))

  return c.json({ code: 0, data })
})

// -------------------------------------------------------------------------
// GET /rsshub/status — get user's rsshub usage status
// -------------------------------------------------------------------------
app.get("/status", async (c) => {
  const userId = c.get("session")!.user.id

  const usageRows = await db
    .select()
    .from(rsshubUsageTable)
    .where(eq(rsshubUsageTable.userId, userId))
    .execute()

  const usage = usageRows.length > 0 ? usageRows[0] : undefined

  return c.json({
    code: 0,
    data: {
      ...(usage ? { usage } : {}),
      purchase: null,
    },
  })
})

// -------------------------------------------------------------------------
// GET /rsshub — get instance by query param `id`
// -------------------------------------------------------------------------
const getQuerySchema = z.object({ id: z.string() })

app.get("/", async (c) => {
  const queryResult = getQuerySchema.safeParse(c.req.query())
  if (!queryResult.success) {
    return c.json({ code: 400, message: "id is required" }, 400)
  }

  const { id } = queryResult.data

  const rows = await db.select().from(rsshubTable).where(eq(rsshubTable.id, id)).execute()

  if (rows.length === 0) {
    return c.json({ code: 404, message: "Instance not found" }, 404)
  }

  const instance = rows[0]!

  return c.json({
    code: 0,
    data: {
      instance: {
        ...instance,
        errorAt: instance.errorAt ? instance.errorAt.toISOString() : null,
      },
      purchase: null,
    },
  })
})

// -------------------------------------------------------------------------
// POST /rsshub — create a new RSSHub instance
// -------------------------------------------------------------------------
const createBodySchema = z.object({
  baseUrl: z.string().url(),
  accessKey: z.string().optional(),
  id: z.string().optional(),
})

app.post("/", async (c) => {
  const body = await c.req.json().catch(() => ({}))

  // Check for missing baseUrl specifically before full validation
  if (!body.baseUrl) {
    return c.json({ code: 400, message: "baseUrl is required" }, 400)
  }

  const result = createBodySchema.safeParse(body)
  if (!result.success) {
    return c.json({ code: 400, message: "Invalid request body" }, 400)
  }

  const session = c.get("session")!
  const userId = session.user.id
  const { baseUrl, accessKey, id: providedId } = result.data

  const instanceId = providedId ?? generateSnowflakeId()

  await db
    .insert(rsshubTable)
    .values({
      id: instanceId,
      baseUrl,
      accessKey: accessKey ?? null,
      ownerUserId: userId,
    })
    .execute()

  return c.json({ code: 0, data: null })
})

// -------------------------------------------------------------------------
// POST /rsshub/use — set active RSSHub instance for user
// -------------------------------------------------------------------------
const useBodySchema = z.object({
  id: z.string().nullable(),
  durationInMonths: z.number().optional(),
})

app.post("/use", async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const result = useBodySchema.safeParse(body)
  if (!result.success) {
    return c.json({ code: 400, message: "Invalid request body" }, 400)
  }

  const session = c.get("session")!
  const userId = session.user.id
  const { id: rsshubId } = result.data

  if (rsshubId === null) {
    // Reset: delete existing usage record for user
    await db.delete(rsshubUsageTable).where(eq(rsshubUsageTable.userId, userId)).execute()

    return c.json({ code: 0, data: null })
  }

  // Verify instance exists
  const instanceRows = await db
    .select({ id: rsshubTable.id })
    .from(rsshubTable)
    .where(eq(rsshubTable.id, rsshubId))
    .execute()

  if (instanceRows.length === 0) {
    return c.json({ code: 404, message: "Instance not found" }, 404)
  }

  // Delete existing usage for this user, then insert new one
  await db.delete(rsshubUsageTable).where(eq(rsshubUsageTable.userId, userId)).execute()

  await db
    .insert(rsshubUsageTable)
    .values({
      id: generateSnowflakeId(),
      rsshubId,
      userId,
    })
    .execute()

  return c.json({ code: 0, data: null })
})

// -------------------------------------------------------------------------
// DELETE /rsshub — delete an RSSHub instance
// -------------------------------------------------------------------------
const deleteBodySchema = z.object({ id: z.string() })

app.delete("/", async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const result = deleteBodySchema.safeParse(body)
  if (!result.success) {
    return c.json({ code: 400, message: "id is required" }, 400)
  }

  const session = c.get("session")!
  const userId = session.user.id
  const { id } = result.data

  // Only allow deleting instances owned by the current user
  const deleted = await db
    .delete(rsshubTable)
    .where(and(eq(rsshubTable.id, id), eq(rsshubTable.ownerUserId, userId)))
    .returning({ id: rsshubTable.id })

  if (!deleted || (Array.isArray(deleted) && deleted.length === 0)) {
    return c.json({ code: 404, message: "Instance not found" }, 404)
  }

  return c.json({ code: 0, data: null })
})

export const rsshubRoute = app
