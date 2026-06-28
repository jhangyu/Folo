import { eq, inArray } from "drizzle-orm"
import { Hono } from "hono"
import { z } from "zod"

import { db, usersTable } from "../db"
import type { AuthVariables } from "../middleware"
import { requireAuth } from "../middleware"

const app = new Hono<{ Variables: AuthVariables }>()

app.use("/*", requireAuth)

const profileColumns = {
  id: usersTable.id,
  name: usersTable.name,
  handle: usersTable.handle,
  image: usersTable.image,
  bio: usersTable.bio,
  website: usersTable.website,
  socialLinks: usersTable.socialLinks,
  createdAt: usersTable.createdAt,
  updatedAt: usersTable.updatedAt,
}

app.get("/", async (c) => {
  const id = c.req.query("id")
  const handleParam = c.req.query("handle")

  if (!id && !handleParam) {
    return c.json({ code: 400, message: "id or handle query param is required" }, 400)
  }

  const rows = await db
    .select(profileColumns)
    .from(usersTable)
    .where(handleParam ? eq(usersTable.handle, handleParam) : eq(usersTable.id, id!))
    .execute()

  const profile = rows[0]
  if (!profile) {
    return c.json({ code: 404, message: "Profile not found" }, 404)
  }

  return c.json({ code: 0, data: profile })
})

const batchBodySchema = z.object({
  ids: z.array(z.string()).min(1).max(100),
})

app.post("/batch", async (c) => {
  const rawBody = await c.req.json().catch(() => null)
  const parsed = batchBodySchema.safeParse(rawBody)
  if (!parsed.success) {
    return c.json(
      { code: 400, message: "Invalid request body", errors: parsed.error.flatten() },
      400,
    )
  }

  const { ids } = parsed.data

  const rows = await db
    .select(profileColumns)
    .from(usersTable)
    .where(inArray(usersTable.id, ids))
    .execute()

  const result: Record<string, (typeof rows)[0]> = Object.fromEntries(rows.map((r) => [r.id, r]))

  return c.json({ code: 0, data: result })
})

export const profilesRoute = app
