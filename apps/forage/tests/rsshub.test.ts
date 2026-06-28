import { describe, it } from "vitest"

// Note: The rsshub route (/rsshub) is not yet mounted in the app.
// These tests document the expected contract and will pass/fail once the
// route is implemented and mounted.

// ---------------------------------------------------------------------------
// GET /rsshub/list
// ---------------------------------------------------------------------------
describe("GET /rsshub/list", () => {
  it.todo("happy path — returns array of instances with owner info")
  it.todo("happy path — returns empty array when no instances registered")
  it.todo("auth failure — unauthenticated request returns 401")
})

// ---------------------------------------------------------------------------
// GET /rsshub/:id
// ---------------------------------------------------------------------------
describe("GET /rsshub/:id", () => {
  it.todo("happy path — returns instance with baseUrl and accessKey for valid id")
  it.todo("auth failure — unauthenticated request returns 401")
  it.todo("not found — non-existent instance id returns 404")
})

// ---------------------------------------------------------------------------
// POST /rsshub
// ---------------------------------------------------------------------------
describe("POST /rsshub", () => {
  it.todo("happy path — creates instance with baseUrl only")
  it.todo("happy path — creates instance with baseUrl and accessKey")
  it.todo("auth failure — unauthenticated request returns 401")
  it.todo("validation error — missing required baseUrl returns 400")
  it.todo("validation error — invalid baseUrl format returns 400")
})

// ---------------------------------------------------------------------------
// POST /rsshub/use
// ---------------------------------------------------------------------------
describe("POST /rsshub/use", () => {
  it.todo("happy path — sets specified instance as active")
  it.todo("happy path — passing null id resets to default public instance")
  it.todo("auth failure — unauthenticated request returns 401")
  it.todo("validation error — missing id field returns 400")
  it.todo("not found — non-existent instance id returns 404")
})

// ---------------------------------------------------------------------------
// DELETE /rsshub/:id
// ---------------------------------------------------------------------------
describe("DELETE /rsshub/:id", () => {
  it.todo("happy path — successfully deletes existing instance")
  it.todo("auth failure — unauthenticated request returns 401")
  it.todo("not found — deleting a non-existent instance returns 404")
})

// ---------------------------------------------------------------------------
// GET /rsshub/status
// ---------------------------------------------------------------------------
describe("GET /rsshub/status", () => {
  it.todo("happy path — returns connected status for a reachable instance")
  it.todo("happy path — returns disconnected status when instance is unreachable")
  it.todo("auth failure — unauthenticated request returns 401")
})
