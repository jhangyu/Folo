import type { Context, Next } from "hono"
import { createMiddleware } from "hono/factory"

import { auth } from "../auth"

export type SessionUser = {
  id: string
  email: string
  name: string | null
  image: string | null
}

export type AuthVariables = {
  session: {
    user: SessionUser
    sessionId: string
  } | null
}

/**
 * Auth middleware — validates session via better-auth on every request.
 *
 * This middleware is non-blocking — it attaches the session to context if found,
 * but does NOT reject unauthenticated requests (use `requireAuth` for protected routes).
 */
export const authMiddleware = createMiddleware<{ Variables: AuthVariables }>(
  async (c: Context, next: Next) => {
    const session = await auth.api.getSession({ headers: c.req.raw.headers })
    c.set(
      "session",
      session ? { user: session.user as SessionUser, sessionId: session.session.id } : null,
    )
    return next()
  },
)

/**
 * Middleware that requires an authenticated session.
 * Returns 401 if no valid session is found.
 */
export const requireAuth = createMiddleware<{ Variables: AuthVariables }>(
  async (c: Context, next: Next) => {
    const session = c.get("session")
    if (!session) {
      return c.json({ code: 401, message: "Authentication required" }, 401)
    }
    return next()
  },
)
