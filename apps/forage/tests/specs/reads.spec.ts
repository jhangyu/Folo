import type { ApiEndpointSpec } from "./auth.spec"

/**
 * API specs for read-status endpoints.
 * Source: docs/logs/2026-06-24/backend-api-requirements.md Section 8
 * Route: /reads (apps/forage/src/routes/reads.ts)
 */
export const readsSpecs: ApiEndpointSpec[] = [
  // -----------------------------------------------------------------------
  // GET /reads — get unread counts per feed
  // -----------------------------------------------------------------------
  {
    method: "GET",
    path: "/reads",
    description: "Get unread counts per feed, optionally filtered by view",
    cases: [
      {
        name: "happy path — returns unread count map filtered by view",
        request: {
          query: { view: "0" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            feed_abc123: 5,
            feed_def456: 12,
          },
        },
      },
      {
        name: "happy path — returns unread count map for all views when view is omitted",
        request: {
          query: {},
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            feed_abc123: 5,
            feed_def456: 12,
            feed_ghi789: 0,
          },
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          query: { view: "0" },
        },
        expectedStatus: 401,
        expectedResponse: { code: 401 },
      },
      {
        name: "validation error — view value out of range returns 400",
        request: {
          query: { view: "99" },
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "Invalid query parameters",
        },
      },
    ],
  },

  // -----------------------------------------------------------------------
  // POST /reads — mark entries as read (batched)
  // -----------------------------------------------------------------------
  {
    method: "POST",
    path: "/reads",
    description: "Mark one or more entries as read (client batches with 100ms aggregation window)",
    cases: [
      {
        name: "happy path — marks entries as read with entryIds array",
        request: {
          body: { entryIds: ["entry_aaa", "entry_bbb"] },
        },
        expectedStatus: 200,
        expectedResponse: { code: 0, data: null },
      },
      {
        name: "happy path — marks inbox entries as read with isInbox and readHistories",
        request: {
          body: {
            entryIds: ["entry_inbox_111"],
            isInbox: true,
            readHistories: ["entry_inbox_111"],
          },
        },
        expectedStatus: 200,
        expectedResponse: { code: 0, data: null },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: { entryIds: ["entry_aaa"] },
        },
        expectedStatus: 401,
        expectedResponse: { code: 401 },
      },
      {
        name: "validation error — missing entryIds in body returns 400",
        request: {
          body: {},
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "entryIds array is required",
        },
      },
    ],
  },

  // -----------------------------------------------------------------------
  // DELETE /reads — mark entry as unread
  // -----------------------------------------------------------------------
  {
    method: "DELETE",
    path: "/reads",
    description: "Mark a single entry as unread",
    cases: [
      {
        name: "happy path — marks a feed entry as unread",
        request: {
          body: { entryId: "entry_aaa" },
        },
        expectedStatus: 200,
        expectedResponse: { code: 0, data: null },
      },
      {
        name: "happy path — marks an inbox entry as unread with isInbox flag",
        request: {
          body: { entryId: "entry_inbox_111", isInbox: true },
        },
        expectedStatus: 200,
        expectedResponse: { code: 0, data: null },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: { entryId: "entry_aaa" },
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

  // -----------------------------------------------------------------------
  // POST /reads/all — mark all entries as read
  // -----------------------------------------------------------------------
  {
    method: "POST",
    path: "/reads/all",
    description: "Mark all entries as read, with optional scope filters",
    cases: [
      {
        name: "happy path — marks all entries as read with no filters",
        request: {
          body: {},
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: { read: {} },
        },
      },
      {
        name: "happy path — marks all entries in a specific view/feedId as read",
        request: {
          body: {
            view: 0,
            feedId: "feed_abc123",
            startTime: 1_700_000_000_000,
            endTime: 1_750_000_000_000,
            excludePrivate: true,
          },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: { read: { feed_abc123: 0 } },
        },
      },
      {
        name: "happy path — marks all entries for a list as read",
        request: {
          body: { listId: "list_xyz" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: { read: {} },
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: { feedId: "feed_abc123" },
        },
        expectedStatus: 401,
        expectedResponse: { code: 401 },
      },
      {
        name: "validation error — view value out of range returns 400",
        request: {
          body: { view: 99 },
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
  // GET /reads/total-count — get total unread count (Dock badge)
  // -----------------------------------------------------------------------
  {
    method: "GET",
    path: "/reads/total-count",
    description: "Get total unread entry count across all feeds (used for OS Dock badge)",
    cases: [
      {
        name: "happy path — returns total unread count",
        request: {},
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: { count: 17 },
        },
      },
      {
        name: "happy path — returns zero when all entries are read",
        request: {},
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: { count: 0 },
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {},
        expectedStatus: 401,
        expectedResponse: { code: 401 },
      },
    ],
  },
]
