import { Hono } from "hono"

import { auth } from "../auth"
import { corsMiddleware } from "../middleware/cors"

/**
 * Auth route — mounts the better-auth HTTP handler.
 *
 * Mounted at `/better-auth` in index.ts; better-auth is configured with basePath="/better-auth".
 *
 * CORS note: better-auth's handler receives the raw Request and returns a raw
 * Response, which bypasses Hono's middleware response-header pipeline.  We
 * therefore apply the CORS middleware directly on this sub-app so that
 * OPTIONS preflight requests are answered with proper CORS headers *before*
 * they reach auth.handler().
 *
 * Handled endpoints (managed automatically by better-auth):
 *   POST /better-auth/sign-in/email
 *   POST /better-auth/sign-in/social
 *   POST /better-auth/sign-in/magic-link
 *   POST /better-auth/sign-up/email
 *   POST /better-auth/sign-out
 *   GET  /better-auth/get-session
 *   POST /better-auth/update-user
 *   POST /better-auth/change-email
 *   POST /better-auth/change-password
 *   POST /better-auth/forget-password
 *   POST /better-auth/reset-password
 *   POST /better-auth/send-verification-email
 *   POST /better-auth/link-social
 *   POST /better-auth/unlink-account
 *   GET  /better-auth/list-accounts
 *   GET  /better-auth/get-providers
 *   POST /better-auth/delete-user-custom   (custom plugin)
 *   POST /better-auth/one-time-token/apply (custom plugin)
 *   POST /better-auth/two-factor/enable
 *   POST /better-auth/two-factor/disable
 *   POST /better-auth/two-factor/verify-totp
 */
const app = new Hono()

// Apply CORS directly so OPTIONS preflight is handled before auth.handler()
app.use("/*", corsMiddleware)

// NOTE: GET /better-auth/get-session — SDK contract limitation
// The SDK expects a `{ code: 0, ...session }` wrapper, but `auth.handler` is a
// raw better-auth passthrough that returns a native `Response` object directly,
// bypassing Hono's middleware pipeline.  Intercepting and re-wrapping the
// response here would require fully buffering the body and rebuilding headers,
// which risks breaking cookie/auth semantics.  This route is therefore left as
// a direct passthrough.  The desktop client should handle the unwrapped
// better-auth session shape for this endpoint specifically.
app.all("/*", (c) => {
  return auth.handler(c.req.raw)
})

export const authRoute = app
