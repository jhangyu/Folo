import type { ApiEndpointSpec } from "./auth.spec"

/**
 * API specs for collections (bookmarks) endpoints.
 * Source: docs/logs/2026-06-24/backend-api-requirements.md Section 9
 * Route: /collections (apps/forage/src/routes/collections.ts)
 *
 * Note: Collection listing uses POST /entries with { isCollection: true } —
 * there is no separate list endpoint.
 */
export const collectionsSpecs: ApiEndpointSpec[] = [
  // -----------------------------------------------------------------------
  // GET /collections — check if entry is collected/starred
  // -----------------------------------------------------------------------
  {
    method: "GET",
    path: "/collections",
    description: "Check whether the authenticated user has starred/collected a given entry",
    cases: [
      {
        name: "happy path — returns true when the entry is in the user's collection",
        request: {
          query: { entryId: "entry_abc123" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: true,
        },
      },
      {
        name: "happy path — returns false when the entry is not in the user's collection",
        request: {
          query: { entryId: "entry_not_collected" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: false,
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          query: { entryId: "entry_abc123" },
        },
        expectedStatus: 401,
        expectedResponse: { code: 401 },
      },
      {
        name: "validation error — missing entryId query parameter returns 400",
        request: {
          query: {},
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "entryId is required",
        },
      },
    ],
  },

  // -----------------------------------------------------------------------
  // POST /collections — star/collect entry
  // -----------------------------------------------------------------------
  {
    method: "POST",
    path: "/collections",
    description: "Add an entry to the authenticated user's collection (star/bookmark)",
    cases: [
      {
        name: "happy path — collects entry without view",
        request: {
          body: { entryId: "entry_abc123" },
        },
        expectedStatus: 200,
        expectedResponse: { code: 0, data: {} },
      },
      {
        name: "happy path — collects entry with optional view hint",
        request: {
          body: { entryId: "entry_abc123", view: 0 },
        },
        expectedStatus: 200,
        expectedResponse: { code: 0, data: {} },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: { entryId: "entry_abc123" },
        },
        expectedStatus: 401,
        expectedResponse: { code: 401 },
      },
      {
        name: "validation error — missing entryId in body returns 400",
        request: {
          body: {},
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "entryId is required",
        },
      },
      {
        name: "validation error — view value out of range returns 400",
        request: {
          body: { entryId: "entry_abc123", view: 99 },
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "Invalid request body",
        },
      },
    ],
  },

  // -----------------------------------------------------------------------
  // DELETE /collections — unstar/uncollect entry
  // -----------------------------------------------------------------------
  {
    method: "DELETE",
    path: "/collections",
    description: "Remove an entry from the authenticated user's collection (unstar/unbookmark)",
    cases: [
      {
        name: "happy path — removes entry from collection",
        request: {
          body: { entryId: "entry_abc123" },
        },
        expectedStatus: 200,
        expectedResponse: { code: 0, data: {} },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: { entryId: "entry_abc123" },
        },
        expectedStatus: 401,
        expectedResponse: { code: 401 },
      },
      {
        name: "validation error — missing entryId in body returns 400",
        request: {
          body: {},
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "entryId is required",
        },
      },
    ],
  },
]
