import { describe, it } from "vitest"

// Note: The analytics route (POST /data/analytics) is not yet mounted in
// the app. These tests document the expected contract and will exercise the
// real implementation once it is wired up.

// ---------------------------------------------------------------------------
// POST /data/analytics
// ---------------------------------------------------------------------------
describe("POST /data/analytics", () => {
  it.todo(
    "happy path — sends full event batch with client_id, user_id, events, and user_properties",
  )
  it.todo("happy path — sends minimal event batch with only required fields")
  it.todo("happy path — sends multiple events in a single batch")
  it.todo("auth failure — sending with invalid session still succeeds (public endpoint)")
  it.todo("validation error — missing required client_id returns 400")
  it.todo("validation error — missing required events array returns 400")
  it.todo("validation error — events array is empty returns 400")
})
