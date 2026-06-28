import { eq } from "drizzle-orm"
import { Hono } from "hono"
import { z } from "zod"

import { db, settingsTable } from "../db"
import type { AuthVariables } from "../middleware"
import { requireAuth } from "../middleware"

/**
 * Settings routes
 *
 * GET   /settings  — fetch all settings for the authenticated user
 * PATCH /settings  — update settings by tab
 *
 * API spec reference: section 18 (Settings & Utilities)
 */
const app = new Hono<{ Variables: AuthVariables }>()

app.use("/*", requireAuth)

// ---------------------------------------------------------------------------
// Zod schemas — explicit per-tab payloads
// ---------------------------------------------------------------------------

const appearancePayloadSchema = z.object({
  wideMode: z.boolean().optional(),
  customCSS: z.string().optional(),
  uiTextSize: z.number().optional(),
  modalOpaque: z.boolean().optional(),
  feedColWidth: z.number().optional(),
  modalOverlay: z.boolean().optional(),
  reduceMotion: z.boolean().optional(),
  timelineTabs: z
    .object({
      hidden: z.array(z.string()),
      visible: z.array(z.string()),
    })
    .optional(),
  toolbarOrder: z
    .object({
      main: z.array(z.string()),
      more: z.array(z.string()),
    })
    .optional(),
  entryColWidth: z.number().optional(),
  showDockBadge: z.boolean().optional(),
  hideExtraBadge: z.boolean().optional(),
  modalDraggable: z.boolean().optional(),
  thumbnailRatio: z.string().optional(),
  hideRecentReader: z.boolean().optional(),
  usePointerCursor: z.boolean().optional(),
  guessCodeLanguage: z.boolean().optional(),
  pictureViewMasonry: z.boolean().optional(),
  codeHighlightThemeDark: z.string().optional(),
  sidebarShowUnreadCount: z.boolean().optional(),
  codeHighlightThemeLight: z.string().optional(),
  readerRenderInlineStyle: z.boolean().optional(),
  pictureViewFilterNoImage: z.boolean().optional(),
})

const generalPayloadSchema = z.object({
  summary: z.boolean().optional(),
  updated: z.number().optional(),
  autoGroup: z.boolean().optional(),
  unreadOnly: z.boolean().optional(),
  groupByDate: z.boolean().optional(),
  reduceRefetch: z.boolean().optional(),
  startupScreen: z.string().optional(),
  hoverMarkUnread: z.boolean().optional(),
  jumpOutLinkWarn: z.boolean().optional(),
  renderMarkUnread: z.boolean().optional(),
  scrollMarkUnread: z.boolean().optional(),
})

const aiShortcutSchema = z.object({
  id: z.string(),
  icon: z.string().optional(),
  name: z.string(),
  prompt: z.string().optional(),
  enabled: z.boolean().optional(),
  defaultPrompt: z.string().optional(),
  displayTargets: z.array(z.string()).optional(),
})

const aiPayloadSchema = z.object({
  shortcuts: z.array(aiShortcutSchema).optional(),
})

const patchBodySchema = z.discriminatedUnion("tab", [
  z.object({ tab: z.literal("appearance"), payload: appearancePayloadSchema }),
  z.object({ tab: z.literal("general"), payload: generalPayloadSchema }),
  z.object({ tab: z.literal("ai"), payload: aiPayloadSchema }),
])

// ---------------------------------------------------------------------------
// GET /settings
// ---------------------------------------------------------------------------

app.get("/", async (c) => {
  const userId = c.get("session")!.user.id

  const rows = await db
    .select()
    .from(settingsTable)
    .where(eq(settingsTable.userId, userId))
    .execute()

  const row = rows[0]

  const settings = {
    appearance: (row?.appearance ?? {}) as Record<string, unknown>,
    general: (row?.general ?? {}) as Record<string, unknown>,
    ai: (row?.ai ?? {}) as Record<string, unknown>,
  }

  const toISO = (v: Date | string | null | undefined): string | null => {
    if (!v) return null
    return v instanceof Date ? v.toISOString() : v
  }

  return c.json({
    code: 0,
    settings,
    updated: {
      appearance: toISO(row?.appearanceUpdatedAt),
      general: toISO(row?.generalUpdatedAt),
      ai: toISO(row?.aiUpdatedAt),
    },
  })
})

// ---------------------------------------------------------------------------
// PATCH /settings
// ---------------------------------------------------------------------------

app.patch("/", async (c) => {
  const userId = c.get("session")!.user.id

  const rawBody = await c.req.json().catch(() => null)
  const parsed = patchBodySchema.safeParse(rawBody)
  if (!parsed.success) {
    return c.json(
      { code: 400, message: "Invalid request body", errors: parsed.error.flatten() },
      400,
    )
  }

  const { tab, payload } = parsed.data

  const tabUpdatedAtCol = `${tab}UpdatedAt` as
    | "appearanceUpdatedAt"
    | "generalUpdatedAt"
    | "aiUpdatedAt"
  const now = new Date()

  await db
    .insert(settingsTable)
    .values({ userId, [tab]: payload, [tabUpdatedAtCol]: now, updatedAt: now })
    .onConflictDoUpdate({
      target: settingsTable.userId,
      set: { [tab]: payload, [tabUpdatedAtCol]: now, updatedAt: now },
    })
    .execute()

  return c.json({
    code: 0,
    settings: { [tab]: payload },
    updated: { [tab]: now.toISOString() },
  })
})

export const settingsRoute = app
